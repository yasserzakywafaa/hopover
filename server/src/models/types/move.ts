import { ObjectId } from "mongodb";

/** Pipeline steps shown to the merchant, in order. Redirector joins after the preview gate. */
export const MOVE_STEPS = ["reader", "designer", "mover", "checker"] as const;
export type MoveStepName = (typeof MOVE_STEPS)[number];
/** "blocked" = waiting for a person (not an error the merchant caused). */
export type MoveStepStatus = "queued" | "running" | "done" | "failed" | "skipped" | "blocked";

/** Sub-progress a step reports while it runs, e.g. 2 of 4 pages captured. */
export interface StepProgress {
  done: number;
  total: number;
  /** What is happening now, in plain words (English; the web maps known codes). */
  label?: string;
}

export interface MoveStep {
  status: MoveStepStatus;
  startedAt?: Date;
  endedAt?: Date;
  attempts: number;
  error?: string;
  progress?: StepProgress;
}

export type MoveTier = "preview" | "switch" | "standard";
export type MoveStatus = "running" | "preview_ready" | "needs_person" | "failed";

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
  shopify?: { storeDomain: string; previewPassword: string; themeId?: string };
  /** Small, merchant-safe facts about the move, shown on the status page. */
  summary?: MoveSummary;
  metrics: MoveMetrics;
  requestIp?: string;
  createdAt: Date;
  updatedAt: Date;
  transferredAt?: Date;
  personalDataExpiresAt?: Date;
}

export interface MoveSummary {
  site?: { title?: string; logoUrl?: string; faviconUrl?: string };
  found?: {
    products: number;
    variants: number;
    images: number;
    pages: number;
    collections: number;
    reviews: number;
    urls: number;
  };
  productSample?: { title: string; imageUrl?: string; price?: { amount: number; currency: string }; url: string }[];
  /** Out-of-scope or attention items from the Reader (brief §7). */
  notes?: { code: string; detail: string }[];
  design?: {
    colors: string[];
    fonts: { heading: string; body: string; headingShopify?: string; bodyShopify?: string };
    sections: string[];
    screens: string[];
    fontSwaps: string[];
  };
  /** Pages with a Shopify ("after") screenshot, set by the Checker. */
  compare?: { roles: string[] };
  /** How closely the Shopify preview matches the source site, set by the Checker. */
  fidelity?: Fidelity;
}

/** Keys of the Checker's storefront checks (the web translates each one). */
export type FidelityCheckKey = "logo" | "colors" | "fonts" | "menu" | "hero" | "placeholders" | "products" | "buttons";

export interface FidelityCheck {
  key: FidelityCheckKey;
  ok: boolean;
  /** Plain-English facts behind the result (for our team; the web shows a translated label). */
  detail: string;
}

/** Visual similarity of one page at one width, 0–100. */
export interface FidelityVisual {
  role: string;
  device: "desktop" | "mobile";
  score: number;
}

/**
 * The Checker's verdict, 0–100: 60% visual similarity (average over pages
 * and widths) + 40% share of storefront checks passed. A signal, not a gate.
 */
export interface Fidelity {
  score: number;
  visual: FidelityVisual[];
  checks: FidelityCheck[];
}

/** What GET /api/v1/moves/:token returns (no email, no IP). */
export interface PublicMove {
  sourceUrl: string;
  tier: MoveTier;
  status: MoveStatus;
  squarespaceVersion?: "7.0" | "7.1";
  steps: {
    name: MoveStepName;
    status: MoveStepStatus;
    startedAt?: Date;
    endedAt?: Date;
    progress?: StepProgress;
    /** 0–100 for this step. */
    percent: number;
  }[];
  /** Whole move, 0–100, weighted by how long each step usually takes. */
  percent: number;
  /** Rough minutes left while running; undefined otherwise. */
  minutesLeft?: number;
  /** Running, but nothing happened for a while (e.g. a restart): it resumes by itself. */
  stalled?: boolean;
  summary?: MoveSummary;
  preview?: { url: string; password: string };
  createdAt: Date;
  updatedAt: Date;
}
