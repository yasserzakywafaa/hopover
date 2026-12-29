import { AdminMove } from "src/shared/types/admin";

export const money = (cents?: number, currency = "usd") =>
  typeof cents === "number" ? new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase() }).format(cents / 100) : "—";

export const when = (value?: string) => (value ? new Date(value).toLocaleString() : "—");

export const day = (value?: string) => (value ? new Date(value).toLocaleDateString() : "—");

export const phaseOf = (phase?: string) => (phase === "full" ? "full" : "preview");

/** The step that waits for the merchant to connect their store again, if any. */
export const disconnectedStep = (move: AdminMove) =>
  move.status === "needs_person"
    ? Object.entries(move.steps ?? {}).find(([, step]) => step.status === "blocked" && step.code === "store_disconnected")?.[0]
    : undefined;

/** Key under `status.`: says why a move stopped when we know it. */
export const statusKey = (move: AdminMove) => (disconnectedStep(move) ? "store_disconnected" : move.status);

/** Archived moves keep only the store's domain. */
export const moveName = (move: AdminMove) => move.sourceUrl ?? move.target?.shop ?? move._id;
