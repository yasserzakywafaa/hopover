import { Move, MoveStepName, StepStopCode } from "../../models/types";

import { ObjectId } from "mongodb";

export type MoveWithId = Move & { _id: ObjectId };

export interface StepContext {
  move: MoveWithId;
  log: (message: string, extra?: Record<string, unknown>) => void;
  /** Reports sub-progress shown to the merchant ("2 of 4 pages captured"). */
  progress: (done: number, total: number, label?: string) => Promise<void>;
}

/**
 * A pipeline step (brief §0: "code, not bots"). Steps must be idempotent:
 * running one twice for the same move gives the same result, so a failed run
 * can simply be retried.
 */
export interface PipelineStep {
  name: MoveStepName;
  run: (context: StepContext) => Promise<StepResult>;
}

export type StepResult =
  | { outcome: "done"; set?: Partial<Move> }
  | { outcome: "skipped"; reason: string; set?: Partial<Move> }
  /** Stops the move and asks a person to look (admin email, merchant sees "needs a person"). */
  | { outcome: "blocked"; reason: string; code?: StepStopCode }
  /** Not now (e.g. every preview store is busy): run again later; does not count as a failed attempt. */
  | { outcome: "wait"; reason: string; retryInSeconds: number; label?: string };

export class StepError extends Error {
  constructor(
    message: string,
    public readonly retryable = true,
  ) {
    super(message);
    this.name = "StepError";
  }
}
