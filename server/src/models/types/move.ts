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
  /** Why it stopped, when the dashboard and the merchant's page show more than "needs a person". */
  code?: StepStopCode | null;
  progress?: StepProgress;
}

/** store_disconnected: Shopify no longer accepts our access to the merchant's store; they must connect it again. */
export type StepStopCode = "store_disconnected";

/** "switch" / "standard" are the retired tiers: old moves and payments may still carry them. */
export type LegacyPaidTier = "switch" | "standard";
export type MoveTier = "preview" | PaidTier | LegacyPaidTier;
/**
 * preview_ready: the free preview is done (pay to continue).
 * moving / moved: the paid full move into the merchant's own Shopify store.
 */
export type MoveStatus = "running" | "preview_ready" | "needs_person" | "failed" | "moving" | "moved";

/** "preview" runs on our dev store pool; "full" runs after payment into the merchant's own store. */
export type MovePhase = "preview" | "full";
export type PaidTier = "starter" | "growth" | "scale";

export interface PaidTierInfo {
  /** What we charge (USD). Must equal the Stripe price; checkout falls back to this if Stripe disagrees. */
  priceUsd: number;
  /** "Launch price": the struck-through price shown beside it. */
  originalUsd: number;
  maxProducts: number;
  /** Stripe product name (same in Sandbox and Live), used to find its default price. */
  stripeProduct: string;
}

/**
 * Fixed one-off prices by store size, matching the pricing page. Fully automated:
 * the tiers differ only in how many products they move. Over 20,000 products: quote.
 * Ordered small to large (offerFor picks the first that fits).
 */
export const PAID_TIERS: Record<PaidTier, PaidTierInfo> = {
  starter: { priceUsd: 49, originalUsd: 99, maxProducts: 1_000, stripeProduct: "Starter" },
  growth: { priceUsd: 99, originalUsd: 199, maxProducts: 5_000, stripeProduct: "Growth" },
  scale: { priceUsd: 499, originalUsd: 999, maxProducts: 20_000, stripeProduct: "Scale" },
};

/** Largest store a paid move takes (the reader's cap for a full move). */
export const MAX_PAID_PRODUCTS = PAID_TIERS.scale.maxProducts;

/** Where the full move reads products from: Squarespace Commerce API key, product CSV export, or the public site. */
export type ProductSource = "api" | "csv" | "public";

export interface MovePayment {
  status: "pending" | "paid" | "refunded";
  tier: PaidTier | LegacyPaidTier;
  /** Minor units (cents), as Stripe reports it. */
  amountTotal: number;
  currency: string;
  /** free_launch: the launch offer (services/promo/freeLaunch.ts), amountTotal 0. */
  via: "stripe" | "admin" | "free_launch";
  sessionId?: string;
  paymentIntentId?: string;
  paidAt?: Date;
}

/** The merchant's own Shopify store (OAuth install of the Hopover app). Secrets are AES-256-GCM encrypted. */
export interface MoveTarget {
  shop: string;
  via: "oauth" | "dev-pool";
  /** Old non-expiring token; moved to `shopifyTokens` at startup (ShopifyStoreToken). */
  accessTokenEnc?: string;
  scopes?: string[];
  connectedAt?: Date;
  /** Optional Theme Access password the merchant pasted (fallback for theme upload). */
  themeAccessPasswordEnc?: string;
  /** The theme the full move installed (unpublished). */
  themeId?: string;
}

/** Collection `shopifyTokens`: one expiring token pair per merchant store. Both tokens are encrypted like the secrets above. */
export interface ShopifyStoreToken {
  /** The store's myshopify.com domain. */
  _id: string;
  accessTokenEnc: string;
  refreshTokenEnc: string;
  scopes: string[];
  /** The access token works for 1 hour. */
  expiresAt: Date;
  /** After 90 days without a renewal the pair is useless; the document is removed then. */
  refreshExpiresAt: Date;
  updatedAt: Date;
}

export interface MoveProductSource {
  kind: ProductSource;
  squarespaceApiKeyEnc?: string;
  /** Object-store key of the uploaded product CSV. */
  csvKey?: string;
  /** Products the source reports (incl. hidden ones for api/csv). */
  productsInSource?: number;
  hiddenProducts?: number;
  checkedAt?: Date;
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
  /** The token, AES-GCM encrypted, for emails sent later. Missing on old moves. */
  tokenEnc?: string;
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
  /** Another move took over this preview's pool store: the link no longer shows this store (rebuild to see it again). */
  previewReplacedAt?: Date;
  /** Preview store opened (design published) while the Mover still fills it in. */
  previewOpenedAt?: Date;
  /** Since when the Mover waits for a free preview store. */
  poolWaitSince?: Date;
  /** Missing on old moves: treat as "preview". */
  phase?: MovePhase;
  payment?: MovePayment;
  target?: MoveTarget;
  productSource?: MoveProductSource;
  /** The preview's artifacts, kept when the full move starts (its own keys overwrite snapshotKey/designKey/themeKey). */
  previewKeys?: { snapshotKey?: string; designKey?: string; themeKey?: string };
  fullStartedAt?: Date;
  fullFinishedAt?: Date;
  /** Small, merchant-safe facts about the move, shown on the status page. */
  summary?: MoveSummary;
  metrics: MoveMetrics;
  requestIp?: string;
  createdAt: Date;
  updatedAt: Date;
  transferredAt?: Date;
  personalDataExpiresAt?: Date;
  /** Set on what is left of a move after shop/redact (ArchivedMove). */
  archivedAt?: Date;
  archiveReason?: ArchivedMove["archiveReason"];
}

/**
 * The billing record that replaces a paid or free-claimed move when Shopify asks
 * us to delete a store's data. PAID_MOVE.md lists these fields for the privacy
 * policy: change them together.
 */
export interface ArchivedMove {
  _id: ObjectId;
  /** Random, only for the unique index: the merchant's private link stops working. */
  tokenHash: string;
  target: { shop: string };
  tier: MoveTier;
  payment: MovePayment;
  status: MoveStatus;
  createdAt: Date;
  updatedAt: Date;
  fullStartedAt?: Date;
  fullFinishedAt?: Date;
  archivedAt: Date;
  archiveReason: "shop_redact";
  /** MongoDB deletes the record on this date (BILLING_RECORD_RETENTION_YEARS). */
  personalDataExpiresAt: Date;
}

export interface LiveItem {
  kind: "store" | "theme" | "product" | "collection" | "page" | "blog" | "menu";
  title: string;
  imageUrl?: string;
  price?: { amount: number; currency: string };
  at: Date;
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
  /** Free preview limits (products, pages, blog posts), shown so the merchant knows the paid move brings the rest. */
  limits?: { products: number; pages: number; posts: number };
  /** Live feed for the status page: the newest things that landed in the Shopify store. */
  live?: LiveItem[];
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
  /** Set by the full move's Checker. */
  fullReport?: FullMoveReport;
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
  /** The preview link is live but products/pages are still landing (status running). */
  previewFilling?: boolean;
  /** The preview store went to another move; the merchant can rebuild the preview. */
  previewReplaced?: boolean;
  phase: MovePhase;
  /** False until Stripe keys are set on the server. */
  paymentsEnabled: boolean;
  /** The plan this store needs (by products found); quote over 1,000 products. */
  offer?: { tier: PaidTier; priceUsd: number; originalUsd: number; maxProducts: number; products: number } | { quote: true; products: number };
  payment?: { status: MovePayment["status"]; tier: MovePayment["tier"]; amountTotal: number; currency: string; paidAt?: Date; free?: boolean };
  target?: { shop: string; connectedAt?: Date; themeAccess: boolean };
  productSource?: { kind: ProductSource; productsInSource?: number; hiddenProducts?: number };
  /** What is still needed before the full move can start (empty = ready). */
  fullMissing?: ("payment" | "store")[];
  /** The full move stopped because we lost access to the store: the merchant connects it again. */
  reconnectStore?: boolean;
  createdAt: Date;
  updatedAt: Date;
}
