import {
  MOVE_STEPS,
  Move,
  MoveStep,
  MoveStepName,
  MoveStepStatus,
  MoveSummary,
  PAID_TIERS,
  PaidTier,
  LiveItem,
  PublicMove,
  StepProgress,
  StepStopCode,
} from "../../models/types";
import { decryptSecret, encryptSecret } from "../security/secretBox";
import { isStripeConfigured } from "../payments/stripeClient";
import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";
import { createMoveToken, hashMoveToken } from "./moveToken";

import CONFIG from "../../config";
import { ObjectId } from "mongodb";

const moves = () => getCollection<Move>(DBCollectionsEnum.moves);

export const emptySteps = (): Record<MoveStepName, MoveStep> =>
  Object.fromEntries(MOVE_STEPS.map((name) => [name, { status: "queued", attempts: 0 }])) as Record<
    MoveStepName,
    MoveStep
  >;

/** Previews that are never paid for are deleted after 14 days (brief §5, dev store pool). */
const PREVIEW_TTL_DAYS = 14;
export const previewExpiresAt = (createdAt: Date) => new Date(createdAt.getTime() + PREVIEW_TTL_DAYS * 864e5);

/** End of the business year (the calendar year, Swiss time) of a payment or refund, plus the legal retention. */
export const billingRecordExpiresAt = (bookedAt: Date) => {
  const businessYear = new Date(bookedAt.getTime() + 36e5).getUTCFullYear();
  return new Date(Date.UTC(businessYear + CONFIG.BILLING_RECORD_RETENTION_YEARS + 1, 0, 1));
};

export interface CreateMoveInput {
  email: string;
  sourceUrl: string;
  ownsSite: boolean;
  squarespaceVersion?: "7.0" | "7.1";
  requestIp?: string;
}

export const createMove = async (
  input: CreateMoveInput,
): Promise<{ move: Move & { _id: ObjectId }; token: string }> => {
  const token = createMoveToken();
  const now = new Date();
  const move: Move = {
    tokenHash: hashMoveToken(token),
    // Encrypted so emails sent later (preview ready, payment, moved) can include the private link.
    tokenEnc: encryptSecret(token),
    email: input.email.toLowerCase(),
    sourceUrl: input.sourceUrl,
    ownsSite: input.ownsSite,
    tier: "preview",
    status: "running",
    squarespaceVersion: input.squarespaceVersion,
    steps: emptySteps(),
    metrics: { minutesPerStep: {}, humanMinutes: 0, modelCostUsd: 0 },
    requestIp: input.requestIp,
    createdAt: now,
    updatedAt: now,
    personalDataExpiresAt: previewExpiresAt(now),
  };
  const { insertedId } = await moves().insertOne(move);
  return { move: { ...move, _id: insertedId }, token };
};

/** The move's private link token, when it was stored (moves created before this field have none). */
export const moveToken = (move: Move): string | undefined => {
  try {
    return move.tokenEnc ? decryptSecret(move.tokenEnc) : undefined;
  } catch {
    return undefined;
  }
};

export const getMoveByToken = (token: string) =>
  moves().findOne({ tokenHash: hashMoveToken(token) });

export const getMoveById = (moveId: string | ObjectId) =>
  moves().findOne({ _id: new ObjectId(moveId) });

export const countRecentMovesByEmail = (email: string, sinceMs: number) =>
  moves().countDocuments({
    email: email.toLowerCase(),
    createdAt: { $gte: new Date(Date.now() - sinceMs) },
  });

export const listMoves = (limit = 50) =>
  moves()
    .find({}, { projection: { tokenHash: 0, tokenEnc: 0 } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

export const updateMove = (moveId: ObjectId, set: Partial<Move>) =>
  moves().updateOne({ _id: moveId }, { $set: { ...set, updatedAt: new Date() } });

/** A run that only waited (no free preview store) gives its attempt back. */
export const uncountAttempt = (moveId: ObjectId, step: MoveStepName) =>
  moves().updateOne({ _id: moveId, [`steps.${step}.attempts`]: { $gt: 0 } }, { $inc: { [`steps.${step}.attempts`]: -1 } });

/** A pool store is about to be wiped for `keep`: every other preview it showed is gone (also ones from before the pool). */
export const markPreviewsReplaced = (shop: string, keep: ObjectId) =>
  moves().updateMany(
    { _id: { $ne: keep }, "shopify.storeDomain": shop, phase: { $ne: "full" }, previewReplacedAt: { $not: { $type: "date" } } },
    { $set: { previewReplacedAt: new Date(), updatedAt: new Date() } },
  );

/**
 * The preview's pool store went to another move: build it again from the
 * saved snapshot and theme (Mover + Checker only; Reader and Designer are kept).
 * Returns false when there is nothing to rebuild.
 */
export const rebuildPreview = async (moveId: ObjectId): Promise<boolean> => {
  const now = new Date();
  const result = await moves().updateOne(
    { _id: moveId, status: "preview_ready", previewReplacedAt: { $type: "date" }, phase: { $ne: "full" } },
    {
      $set: {
        status: "running",
        "steps.mover": { status: "queued", attempts: 0 },
        "steps.checker": { status: "queued", attempts: 0 },
        updatedAt: now,
      },
      $unset: { previewReplacedAt: "", poolWaitSince: "", previewOpenedAt: "", "summary.live": "" },
    },
  );
  return result.modifiedCount === 1;
};

export const getMoveByPaymentIntent = (paymentIntentId: string) =>
  moves().findOne({ "payment.paymentIntentId": paymentIntentId });

/**
 * A paid move is a customer record (payment, store token, handover report):
 * drop the preview's expiry so the TTL index never deletes it.
 */
export const keepMoveData = (moveId: ObjectId) =>
  moves().updateOne({ _id: moveId }, { $unset: { personalDataExpiresAt: "" } });

/** Records a step transition and, when it ends, its duration in metrics.minutesPerStep. */
export const setStepStatus = async (
  moveId: ObjectId,
  step: MoveStepName,
  status: MoveStepStatus,
  error?: string,
  code?: StepStopCode,
): Promise<void> => {
  const now = new Date();
  const set: Record<string, unknown> = { [`steps.${step}.status`]: status, updatedAt: now };
  const inc: Record<string, number> = {};

  if (status === "running") {
    set[`steps.${step}.startedAt`] = now;
    set[`steps.${step}.error`] = null;
    set[`steps.${step}.code`] = null;
    inc[`steps.${step}.attempts`] = 1;
  } else if (status === "done" || status === "failed" || status === "skipped" || status === "blocked") {
    set[`steps.${step}.endedAt`] = now;
    const move = await getMoveById(moveId);
    const startedAt = move?.steps[step]?.startedAt;
    if (startedAt) {
      set[`metrics.minutesPerStep.${step}`] =
        Math.round(((now.getTime() - startedAt.getTime()) / 60000) * 100) / 100;
    }
  }
  if (error) set[`steps.${step}.error`] = error.slice(0, 2000);
  if (code) set[`steps.${step}.code`] = code;

  await moves().updateOne(
    { _id: moveId },
    Object.keys(inc).length ? { $set: set, $inc: inc } : { $set: set },
  );
};

export const addModelCost = (moveId: ObjectId, usd: number) =>
  moves().updateOne({ _id: moveId }, { $inc: { "metrics.modelCostUsd": usd } });

/**
 * Typical minutes per step (preview move), used to weight the overall % and
 * to estimate time left. Measured on production (grainandknot.com, 3 Nov 2026).
 */
const TYPICAL_MINUTES: Record<MoveStepName, number> = {
  reader: 0.3,
  designer: 0.6,
  mover: 1.2,
  checker: 1.2,
};

/** No update for this long while running = probably a restart; the job resumes by itself. */
const STALLED_AFTER_MS = 3 * 60 * 1000;

const stepFraction = (step: MoveStep, now: number, name: MoveStepName): number => {
  if (step.status === "done" || step.status === "skipped") return 1;
  if (step.status !== "running") return 0;
  if (step.progress && step.progress.total > 0) {
    return Math.min(0.97, step.progress.done / step.progress.total);
  }
  // No sub-progress yet: creep towards 90% over the typical duration.
  const elapsed = step.startedAt ? (now - new Date(step.startedAt).getTime()) / 60000 : 0;
  return Math.min(0.9, elapsed / (TYPICAL_MINUTES[name] * 1.5));
};

/** The plan a store needs, by products found on the site (pricing page limits). */
export const offerFor = (move: Move): PublicMove["offer"] => {
  const products = move.productSource?.productsInSource ?? move.summary?.found?.products;
  if (products === undefined) return undefined;
  const tier = (Object.keys(PAID_TIERS) as PaidTier[]).find((t) => products <= PAID_TIERS[t].maxProducts);
  if (!tier) return { quote: true, products };
  const { priceUsd, originalUsd, maxProducts } = PAID_TIERS[tier];
  return { tier, priceUsd, originalUsd, maxProducts, products };
};

/** The step that waits for the merchant to connect their store again, if any. */
export const disconnectedStep = (move: Move): MoveStepName | undefined =>
  move.status === "needs_person"
    ? MOVE_STEPS.find((name) => move.steps[name].status === "blocked" && move.steps[name].code === "store_disconnected")
    : undefined;

/** What still blocks the full move. */
export const fullMissing = (move: Move): ("payment" | "store")[] => [
  ...(move.payment?.status === "paid" ? [] : (["payment"] as const)),
  ...(move.target?.connectedAt ? [] : (["store"] as const)),
];

export const toPublicMove = (move: Move): PublicMove => {
  const now = Date.now();
  const totalWeight = MOVE_STEPS.reduce((sum, name) => sum + TYPICAL_MINUTES[name], 0);
  let weighted = 0;
  let minutesLeft = 0;

  const stalled =
    (move.status === "running" || move.status === "moving") && now - new Date(move.updatedAt).getTime() > STALLED_AFTER_MS;

  const steps = MOVE_STEPS.map((name) => {
    const step = move.steps[name];
    const fraction = stepFraction(step, now, name);
    weighted += fraction * TYPICAL_MINUTES[name];
    if (step.status === "queued" || step.status === "running") {
      minutesLeft += (1 - fraction) * TYPICAL_MINUTES[name];
    }
    return {
      name,
      status: step.status,
      startedAt: step.startedAt,
      endedAt: step.endedAt,
      progress: step.status === "running" || (step.status === "queued" && step.progress?.label === "waitingForStore") ? step.progress : undefined,
      percent: Math.round(fraction * 100),
    };
  });

  const phase = move.phase ?? "preview";
  const running = move.status === "running" || move.status === "moving";
  return {
    sourceUrl: move.sourceUrl,
    tier: move.tier,
    status: move.status,
    phase,
    paymentsEnabled: isStripeConfigured,
    offer: offerFor(move),
    payment: move.payment && {
      status: move.payment.status,
      tier: move.payment.tier,
      amountTotal: move.payment.amountTotal,
      currency: move.payment.currency,
      paidAt: move.payment.paidAt,
      free: move.payment.via === "free_launch" || undefined,
    },
    target: move.target && { shop: move.target.shop, connectedAt: move.target.connectedAt, themeAccess: Boolean(move.target.themeAccessPasswordEnc) },
    productSource: move.productSource && {
      kind: move.productSource.kind,
      productsInSource: move.productSource.productsInSource,
      hiddenProducts: move.productSource.hiddenProducts,
    },
    fullMissing: phase === "preview" && move.status === "preview_ready" ? fullMissing(move) : undefined,
    reconnectStore: Boolean(disconnectedStep(move)) || undefined,
    squarespaceVersion: move.squarespaceVersion,
    steps,
    percent: move.status === "preview_ready" || move.status === "moved" ? 100 : Math.round((weighted / totalWeight) * 100),
    minutesLeft: running && !stalled ? Math.max(1, Math.ceil(minutesLeft)) : undefined,
    stalled,
    summary: move.summary,
    preview:
      move.shopify && !move.previewReplacedAt && (move.status === "preview_ready" || (move.status === "running" && phase === "preview" && move.previewOpenedAt))
        ? { url: `https://${move.shopify.storeDomain}`, password: move.shopify.previewPassword }
        : undefined,
    previewFilling: (move.status === "running" && phase === "preview" && Boolean(move.previewOpenedAt) && !move.previewReplacedAt) || undefined,
    previewReplaced: phase === "preview" && move.status === "preview_ready" && Boolean(move.previewReplacedAt) || undefined,
    createdAt: move.createdAt,
    updatedAt: move.updatedAt,
  };
};

/** Keeps the newest 40 live items. */
export const pushLive = (moveId: ObjectId, items: Omit<LiveItem, "at">[]) =>
  moves().updateOne(
    { _id: moveId },
    { $push: { "summary.live": { $each: items.map((i) => ({ ...i, at: new Date() })), $slice: -40 } } as never, $set: { updatedAt: new Date() } },
  );

/** Sub-progress while a step runs (cheap single-field update). */
export const setStepProgress = (moveId: ObjectId, step: MoveStepName, progress: StepProgress) =>
  moves().updateOne({ _id: moveId }, { $set: { [`steps.${step}.progress`]: progress, updatedAt: new Date() } });

/** Merges part of the merchant-facing summary (each step adds its own keys). */
export const setSummary = (moveId: ObjectId, part: Partial<MoveSummary>) =>
  moves().updateOne(
    { _id: moveId },
    { $set: { ...Object.fromEntries(Object.entries(part).map(([k, v]) => [`summary.${k}`, v])), updatedAt: new Date() } },
  );

