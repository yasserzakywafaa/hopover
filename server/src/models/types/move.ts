import { ObjectId } from "mongodb";

/** Pipeline steps shown to the merchant, in order. Redirector joins after the preview gate. */
export const MOVE_STEPS = ["reader", "designer", "mover", "checker"] as const;
export type MoveStepName = (typeof MOVE_STEPS)[number];
export type MoveStepStatus = "queued" | "running" | "done" | "failed" | "skipped";

export interface MoveStep {
  status: MoveStepStatus;
  startedAt?: Date;
  endedAt?: Date;
  attempts: number;
  error?: string;
}

export type MoveTier = "preview" | "switch" | "standard";
export type MoveStatus = "running" | "preview_ready" | "failed";

export interface MoveMetrics {
  storeSize?: number;
  minutesPerStep: Partial<Record<MoveStepName, number>>;
  humanMinutes: number;
  modelCostUsd: number;
  dataMismatches?: number;
  designApprovedFirstTry?: boolean;
  redirectPassRate?: number;
  merchantRating?: number;
  shopifyPlan?: string;
}

/** One move = one document (brief §4). Personal data expires 30 days after transfer. */
export interface Move {
  _id?: ObjectId;
  /** sha256 of the private token; the token itself is only ever in the merchant's link. */
  tokenHash: string;
  email: string;
  sourceUrl: string;
  ownsSite: boolean;
  tier: MoveTier;
  status: MoveStatus;
  squarespaceVersion?: "7.0" | "7.1";
  steps: Record<MoveStepName, MoveStep>;
  /** S3 key of the Reader snapshot (never the blob in Mongo). */
  snapshotKey?: string;
  /** Designer outputs: capture (design.json) and Dawn theme files (theme/manifest.json). */
  designKey?: string;
  themeKey?: string;
  /** Font swaps and other things a person should know about the design. */
  designNotes?: string[];
  shopify?: { storeDomain: string; previewPassword: string };
  metrics: MoveMetrics;
  requestIp?: string;
  createdAt: Date;
  updatedAt: Date;
  transferredAt?: Date;
  personalDataExpiresAt?: Date;
}

/** What GET /api/v1/moves/:token returns (no email, no IP). */
export interface PublicMove {
  sourceUrl: string;
  tier: MoveTier;
  status: MoveStatus;
  squarespaceVersion?: "7.0" | "7.1";
  steps: { name: MoveStepName; status: MoveStepStatus; startedAt?: Date; endedAt?: Date }[];
  preview?: { url: string; password: string };
  createdAt: Date;
}
