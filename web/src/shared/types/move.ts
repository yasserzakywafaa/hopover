/** Public view of a move, as returned by GET /api/v1/moves/:token (mirrors server/src/models/types/move.ts). */
export type MoveStepName = "reader" | "designer" | "mover" | "checker";
export type MoveStepStatus = "queued" | "running" | "done" | "failed" | "skipped";

export interface PublicMoveStep {
  name: MoveStepName;
  status: MoveStepStatus;
  startedAt?: string;
  endedAt?: string;
}

export interface PublicMove {
  sourceUrl: string;
  tier: "preview" | "switch" | "standard";
  status: "running" | "preview_ready" | "failed";
  squarespaceVersion?: "7.0" | "7.1";
  steps: PublicMoveStep[];
  preview?: { url: string; password: string };
  createdAt: string;
}
