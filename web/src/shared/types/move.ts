/** Public view of a move, as returned by GET /api/v1/moves/:token (mirrors server/src/models/types/move.ts). */
export type MoveStepName = "reader" | "designer" | "mover" | "checker";
export type MoveStepStatus = "queued" | "running" | "done" | "failed" | "skipped" | "blocked";
/** preview_ready: free preview done (pay to continue). moving / moved: the paid full move into the merchant's own store. */
export type MoveStatus = "running" | "preview_ready" | "needs_person" | "failed" | "moving" | "moved";

/** "preview" runs on our dev store pool; "full" runs after payment into the merchant's own store. */
export type MovePhase = "preview" | "full";
export type PaidTier = "starter" | "growth" | "scale";
/** Retired tiers: old payments may still carry them. */
export type LegacyPaidTier = "switch" | "standard";
/** Where the full move reads products from. */
export type ProductSource = "api" | "csv" | "public";
export type FullMissing = "payment" | "store";

export type MoveOffer = { tier: PaidTier; priceUsd: number; originalUsd: number; maxProducts: number; products: number } | { quote: true; products: number };

export interface PublicMovePayment {
  status: "pending" | "paid" | "refunded";
  tier: PaidTier | LegacyPaidTier;
  /** Minor units (cents). */
  amountTotal: number;
  currency: string;
  paidAt?: string;
  /** The launch offer (FREE_LAUNCH.md): a free Starter move. */
  free?: boolean;
}

export interface PublicMoveTarget {
  shop: string;
  connectedAt?: string;
  themeAccess: boolean;
}

export interface PublicProductSource {
  kind: ProductSource;
  productsInSource?: number;
  hiddenProducts?: number;
}

/** What the full move did, for the merchant's handover checklist. */
export interface FullMoveReport {
  products: { inSource: number; moved: number; hidden: number };
  collections: number;
  pages: number;
  articles: number;
  menus: number;
  redirects: { created: number; existing: number; unmapped: number };
  theme?: { id: string; published: boolean; editorUrl: string; previewUrl: string };
  /** Mismatches found when re-reading the store (empty = everything is there). */
  mismatches: string[];
}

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

/** Something that just landed in the Shopify store (status page live feed). */
export interface LiveItem {
  kind: "store" | "theme" | "product" | "collection" | "page" | "blog" | "menu";
  title: string;
  imageUrl?: string;
  price?: { amount: number; currency: string };
  at: string;
}

export interface MoveSummary {
  /** Free preview limits; the paid move brings everything. */
  limits?: { products: number; pages: number; posts: number };
  live?: LiveItem[];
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
  /** Set by the full move's Checker. */
  fullReport?: FullMoveReport;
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
  tier: "preview" | PaidTier | LegacyPaidTier;
  status: MoveStatus;
  squarespaceVersion?: "7.0" | "7.1";
  steps: PublicMoveStep[];
  percent: number;
  minutesLeft?: number;
  stalled?: boolean;
  summary?: MoveSummary;
  preview?: { url: string; password: string };
  /** The preview link is open while products and pages are still landing. */
  previewFilling?: boolean;
  /** The preview store went to another move: offer to rebuild the preview. */
  previewReplaced?: boolean;
  phase: MovePhase;
  /** False until Stripe keys are set on the server. */
  paymentsEnabled: boolean;
  /** The plan this store needs (by products found); quote over 1,000 products. */
  offer?: MoveOffer;
  payment?: PublicMovePayment;
  target?: PublicMoveTarget;
  productSource?: PublicProductSource;
  /** What is still needed before the full move can start (empty = ready). */
  fullMissing?: FullMissing[];
  /** The full move stopped because we lost access to the store: the merchant connects it again. */
  reconnectStore?: boolean;
  createdAt: string;
  updatedAt: string;
}
