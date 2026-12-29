export interface AdminMoveStep {
  status: string;
  startedAt?: string;
  endedAt?: string;
  attempts: number;
  error?: string;
  /** store_disconnected: the merchant must connect their store again. */
  code?: string | null;
  progress?: { done: number; total: number; label?: string };
}

export interface AdminMove {
  _id: string;
  /** Archived billing records have no email, source or steps. */
  email?: string;
  sourceUrl?: string;
  ownsSite?: boolean;
  tier: string;
  status: string;
  phase?: "preview" | "full";
  squarespaceVersion?: string;
  steps?: Record<string, AdminMoveStep>;
  shopify?: { storeDomain?: string; previewPassword?: string; themeId?: string };
  payment?: { status: string; tier: string; amountTotal: number; currency: string; via: string; paidAt?: string };
  target?: { shop: string; via: string; connectedAt?: string; scopes?: string[]; themeId?: string };
  productSource?: { kind: string; productsInSource?: number; hiddenProducts?: number; csvKey?: string };
  metrics?: { modelCostUsd?: number; humanMinutes?: number; minutesPerStep?: Record<string, number>; storeSize?: number };
  summary?: {
    found?: Record<string, number>;
    notes?: string[];
    live?: { at: string; label?: string; text?: string }[];
    design?: { screens?: string[]; colors?: string[]; fonts?: { heading?: string; body?: string } };
    fidelity?: { score: number; checks?: { key: string; ok: boolean; detail: string }[]; visual?: { role: string; device: string; score: number }[] };
  };
  previewReplacedAt?: string;
  createdAt: string;
  updatedAt: string;
  fullStartedAt?: string;
  fullFinishedAt?: string;
  requestIp?: string;
  archivedAt?: string;
  archiveReason?: string;
  /** Archived records: deleted on this date. */
  personalDataExpiresAt?: string;
}

export interface MoveCounts {
  running: number;
  preview_ready: number;
  needs_person: number;
  failed: number;
  moving: number;
  moved: number;
}

export interface CustomerSummary {
  email: string;
  movesCount: number;
  previews: number;
  fullMoves: number;
  paidCount: number;
  revenueCents: number;
  lastMoveAt: string;
  lastStatus: string;
}

export interface PreviewStoreRow {
  shop: string;
  ready: boolean;
  app?: { ok?: boolean; missing?: string[]; error?: string };
  themeAccess?: boolean;
  storefrontPassword?: boolean;
  moveId?: string;
  busy?: boolean;
  leasedAt?: string;
}

export interface AdminJob {
  _id: string;
  name: string;
  moveId?: string;
  email?: string;
  sourceUrl?: string;
  state: "running" | "failed" | "scheduled" | "completed";
  nextRunAt?: string;
  lastRunAt?: string;
  lastFinishedAt?: string;
  failCount: number;
  failReason?: string;
  lockedAt?: string;
}
