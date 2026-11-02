/** Public view of a move, as returned by GET /api/v1/moves/:token (mirrors server/src/models/types/move.ts). */
export type MoveStepName = "reader" | "designer" | "mover" | "checker";
export type MoveStepStatus = "queued" | "running" | "done" | "failed" | "skipped" | "blocked";
export type MoveStatus = "running" | "preview_ready" | "needs_person" | "failed";

export interface StepProgress {
  done: number;
  total: number;
  label?: string;
}

export interface PublicMoveStep {
  name: MoveStepName;
  status: MoveStepStatus;
  startedAt?: string;
  endedAt?: string;
  progress?: StepProgress;
  percent: number;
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
  notes?: { code: string; detail: string }[];
  design?: {
    colors: string[];
    fonts: { heading: string; body: string; headingShopify?: string; bodyShopify?: string };
    sections: string[];
    screens: string[];
    fontSwaps: string[];
  };
  compare?: { roles: string[] };
  /** How closely the Shopify preview matches the source site (Checker), 0–100. */
  fidelity?: Fidelity;
}

export type FidelityCheckKey = "logo" | "colors" | "fonts" | "menu" | "hero" | "placeholders" | "products" | "buttons";

export interface Fidelity {
  /** 60% visual similarity + 40% checks passed. */
  score: number;
  visual: { role: string; device: "desktop" | "mobile"; score: number }[];
  checks: { key: FidelityCheckKey; ok: boolean; detail: string }[];
}

export interface PublicMove {
  sourceUrl: string;
  tier: "preview" | "switch" | "standard";
  status: MoveStatus;
  squarespaceVersion?: "7.0" | "7.1";
  steps: PublicMoveStep[];
  percent: number;
  minutesLeft?: number;
  stalled?: boolean;
  summary?: MoveSummary;
  preview?: { url: string; password: string };
  createdAt: string;
  updatedAt: string;
}
