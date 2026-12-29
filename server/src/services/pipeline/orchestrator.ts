import { MOVE_STEPS, Move, MoveStepName } from "../../models/types";
import { PipelineStep, StepError, StepResult } from "./types";
import { getMoveById, setStepProgress, setStepStatus, uncountAttempt, updateMove } from "../moves/moveService";

import { Job } from "agenda";
import { ObjectId } from "mongodb";
import { checkerStep } from "./steps/checker";
import { designerStep } from "./steps/designer";
import { getAgenda } from "../agenda/agendaService";
import { moverStep } from "./steps/mover";
import { readerStep } from "./steps/reader";
import { StoreDisconnectedError } from "../shopify/merchantTokens";
import { releasePreviewStoresOf } from "../shopify/previewPool";
import { sendMoveFailedAdminEmail } from "../moves/moveEmails";

const STEPS: Record<MoveStepName, PipelineStep> = {
  reader: readerStep,
  designer: designerStep,
  mover: moverStep,
  checker: checkerStep,
};

const MAX_ATTEMPTS = 3;
const jobName = (step: MoveStepName) => `move:${step}`;

interface StepJobData {
  moveId: string;
}

export const enqueueMoveStep = async (moveId: ObjectId, step: MoveStepName): Promise<void> => {
  // unique() makes enqueueing idempotent: one pending job per move and step.
  await getAgenda()
    .create(jobName(step), { moveId: moveId.toHexString() } satisfies StepJobData)
    .unique({ "data.moveId": moveId.toHexString(), name: jobName(step) })
    .schedule(new Date())
    .save();
};

/** Runs a stopped step again: the move leaves "failed" / "needs a person", or the job would skip it. */
export const resumeStep = async (move: Move & { _id: ObjectId }, step: MoveStepName): Promise<void> => {
  await setStepStatus(move._id, step, "queued");
  await uncountAttempt(move._id, step);
  await updateMove(move._id, { status: move.phase === "full" ? "moving" : "running" });
  await enqueueMoveStep(move._id, step);
};

/** Shopify's shop/redact: nothing may write to the move any more. */
export const cancelMoveJobs = (moveId: ObjectId) => getAgenda().cancel({ names: MOVE_STEPS.map(jobName), data: { moveId: moveId.toHexString() } });

/** Jobs this container is running right now (re-queued on shutdown). */
const runningJobs = new Set<Job<StepJobData>>();

/**
 * Called on SIGTERM (e.g. a deploy). A one-off Agenda job clears its
 * nextRunAt when it starts, so unlocking alone would leave it never picked up
 * again: schedule each interrupted job to run now on the next container.
 * Steps are idempotent, so a re-run is safe.
 */
export const requeueRunningJobs = async (): Promise<number> => {
  const jobs = [...runningJobs];
  for (const job of jobs) {
    job.attrs.lockedAt = undefined;
    job.attrs.nextRunAt = new Date();
    // Not job.save(): it leaves lockedAt as it is, so the job would wait for its lock to expire.
    await getAgenda().db.saveJobState(job.attrs, undefined);
  }
  return jobs.length;
};

const nextStep = (step: MoveStepName): MoveStepName | undefined =>
  MOVE_STEPS[MOVE_STEPS.indexOf(step) + 1];

const runStep = (step: MoveStepName) => async (job: Job<StepJobData>) => {
  runningJobs.add(job);
  try {
    await runStepJob(step, job);
  } finally {
    runningJobs.delete(job);
  }
};

/** Any step can find out that the store is disconnected: always the same stop, not a failure to retry. */
const stopWhenDisconnected = (error: unknown): StepResult => {
  if (error instanceof StoreDisconnectedError) return { outcome: "blocked", reason: error.message, code: "store_disconnected" };
  throw error;
};

export const runStepJob = async (step: MoveStepName, job: Job<StepJobData>) => {
  const moveId = new ObjectId(job.attrs.data.moveId);
  const move = await getMoveById(moveId);
  if (!move || move.archivedAt || move.status === "failed" || move.status === "needs_person") return;
  if (move.steps[step].status === "done" || move.steps[step].status === "skipped") return;

  const log = (message: string, extra?: Record<string, unknown>) =>
    console.log(`[move ${moveId} · ${step}] ${message}`, extra ?? "");

  await setStepStatus(moveId, step, "running");
  log("started");

  try {
    const progress = async (done: number, total: number, label?: string) => {
      try {
        // Progress also proves the job is alive: extend its lock.
        await job.touch();
        await setStepProgress(moveId, step, { done, total, label });
      } catch {
        // Progress is cosmetic: never fail a step because of it.
      }
    };
    const result = await STEPS[step].run({ move, log, progress }).catch(stopWhenDisconnected);

    if (result.outcome === "blocked") {
      await setStepStatus(moveId, step, "blocked", result.reason, result.code);
      await updateMove(moveId, { status: "needs_person" });
      await releasePreviewStoresOf(moveId).catch(() => undefined);
      await sendMoveFailedAdminEmail(move, step, result.reason, result.code);
      log("blocked", { reason: result.reason });
      return;
    }

    if (result.outcome === "wait") {
      // Back to queued; this run does not use up one of the step's attempts.
      await setStepStatus(moveId, step, "queued");
      await uncountAttempt(moveId, step);
      await setStepProgress(moveId, step, { done: 0, total: 1, label: result.label });
      await getAgenda().schedule(`in ${result.retryInSeconds} seconds`, jobName(step), job.attrs.data);
      log("waiting", { reason: result.reason, retryInSeconds: result.retryInSeconds });
      return;
    }

    if (result.set) await updateMove(moveId, result.set);
    await setStepStatus(
      moveId,
      step,
      result.outcome,
      result.outcome === "skipped" ? result.reason : undefined,
    );
    log(result.outcome);

    const next = nextStep(step);
    if (next) await enqueueMoveStep(moveId, next);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const retryable = !(error instanceof StepError) || error.retryable;
    const attempts = (move.steps[step].attempts ?? 0) + 1;
    log("error", { message, attempts });

    if (retryable && attempts < MAX_ATTEMPTS) {
      await setStepStatus(moveId, step, "queued", message);
      await getAgenda().schedule(`in ${attempts * 30} seconds`, jobName(step), job.attrs.data);
      return;
    }
    await setStepStatus(moveId, step, "failed", message);
    await updateMove(moveId, { status: "failed" });
    await releasePreviewStoresOf(moveId).catch(() => undefined);
    await sendMoveFailedAdminEmail(move, step, message);
  }
};

/** Registers the step jobs. Set RUN_JOBS=false on a service that should only serve HTTP. */
export const registerPipelineJobs = (): void => {
  const agenda = getAgenda();
  for (const step of MOVE_STEPS) {
    // A crashed or killed container's job is retried once its lock expires.
    // Steps touch the lock on every progress report, so 5 minutes is enough.
    agenda.define(jobName(step), runStep(step), { concurrency: 2, lockLifetime: 5 * 60 * 1000 });
  }
};
