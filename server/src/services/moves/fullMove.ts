import { MOVE_STEPS, Move, MovePayment, MoveProductSource, PaidTier } from "../../models/types";
import { billingRecordExpiresAt, disconnectedStep, emptySteps, fullMissing, getMoveById, getMoveByPaymentIntent, keepMoveData, moveToken, updateMove } from "./moveService";
import { sendFullMoveStartedEmail, sendPaymentReceivedEmail } from "./moveEmails";

import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { encryptSecret } from "../security/secretBox";
import { enqueueMoveStep, resumeStep } from "../pipeline/orchestrator";

/**
 * The paid full move (PAID_MOVE.md): payment → the merchant's own Shopify
 * store → optional full product source → the same four steps again, into
 * that store. Each transition is idempotent (webhooks and clicks can repeat).
 */

export class FullMoveError extends Error {
  constructor(public readonly code: "not_ready" | "not_paid" | "store_not_connected" | "already_running", public readonly status = 409) {
    super(code);
  }
}

export const markPaid = async (moveId: ObjectId, payment: Omit<MovePayment, "status" | "paidAt">) => {
  const move = await getMoveById(moveId);
  if (!move || move.archivedAt || move.payment?.status === "paid") return false;
  await updateMove(moveId, { payment: { ...payment, status: "paid", paidAt: new Date() } });
  await keepMoveData(moveId);
  const token = moveToken(move);
  if (token) await sendPaymentReceivedEmail(move, token).catch(() => undefined);
  return true;
};

/** Stripe webhook: checkout completed → paid; refund → refunded. Unknown events are ignored. */
export const applyStripeEvent = async (event: Stripe.Event): Promise<string> => {
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    const moveId = session.metadata?.moveId ?? session.client_reference_id;
    if (!moveId || !ObjectId.isValid(moveId)) return "ignored: no move";
    if (session.payment_status !== "paid") return "ignored: not paid yet";
    const changed = await markPaid(new ObjectId(moveId), {
      tier: (session.metadata?.tier as PaidTier) ?? "starter",
      amountTotal: session.amount_total ?? 0,
      currency: session.currency ?? "usd",
      via: "stripe",
      sessionId: session.id,
      paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
    });
    if (!changed) {
      const move = await getMoveById(moveId);
      // Someone paid in Stripe after taking a free launch spot: refund them by hand.
      if (move?.payment?.via === "free_launch") console.warn(`⚠️ Stripe payment ${session.id} for a free launch move ${moveId}: refund it in Stripe`);
    }
    return changed ? "paid" : "already paid";
  }
  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    // Partial refunds keep the move paid; only a full refund changes it.
    if (!charge.refunded) return "ignored: partial refund";
    const moveId = charge.metadata?.moveId;
    const intentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    // The charge may not carry our metadata: fall back to the PaymentIntent saved at checkout.
    const move = moveId && ObjectId.isValid(moveId) ? await getMoveById(moveId) : intentId ? await getMoveByPaymentIntent(intentId) : null;
    if (!move?.payment) return "ignored: no move";
    await updateMove(move._id, {
      payment: { ...move.payment, status: "refunded" },
      // The refund is booked this year: an archived record is kept that much longer.
      ...(move.archivedAt ? { personalDataExpiresAt: billingRecordExpiresAt(new Date()) } : {}),
    });
    return "refunded";
  }
  return `ignored: ${event.type}`;
};

/** The store's token itself is kept per store (services/shopify/merchantTokens.ts). */
export const connectStore = async (moveId: ObjectId, shop: string, scopes: string[]) => {
  const move = await getMoveById(moveId);
  // Connected again: the theme and its password are still the store's.
  const same = move?.target?.via === "oauth" && move.target.shop === shop ? move.target : undefined;
  await updateMove(moveId, { target: { ...same, shop, via: "oauth", scopes, connectedAt: new Date() } });
  // The move stopped because we had lost this store: go on where it stopped.
  const step = move && same && disconnectedStep(move);
  if (step) await resumeStep(move, step);
};

/** Tests and concierge: use a pool dev store (client credentials) as the merchant's store. */
export const connectDevStore = (moveId: ObjectId, shop: string) =>
  updateMove(moveId, { target: { shop, via: "dev-pool", connectedAt: new Date() } });

export const setProductSource = (moveId: ObjectId, source: MoveProductSource) =>
  updateMove(moveId, { productSource: { ...source, checkedAt: new Date() } });

export const setThemeAccessPassword = async (move: Move & { _id: ObjectId }, password: string) => {
  if (!move.target) throw new FullMoveError("store_not_connected");
  await updateMove(move._id, { target: { ...move.target, themeAccessPasswordEnc: encryptSecret(password) } });
};

/** Starts the full move: keeps the preview's artifacts, resets the four steps, queues the Reader. */
export const startFullMove = async (move: Move & { _id: ObjectId }) => {
  if (move.phase === "full") throw new FullMoveError("already_running");
  if (move.status !== "preview_ready") throw new FullMoveError("not_ready");
  const missing = fullMissing(move);
  if (missing.includes("payment")) throw new FullMoveError("not_paid");
  if (missing.includes("store")) throw new FullMoveError("store_not_connected");

  await updateMove(move._id, {
    phase: "full",
    status: "moving",
    tier: move.payment!.tier,
    previewKeys: { snapshotKey: move.snapshotKey, designKey: move.designKey, themeKey: move.themeKey },
    steps: emptySteps(),
    fullStartedAt: new Date(),
  });
  await enqueueMoveStep(move._id, MOVE_STEPS[0]);
  const token = moveToken(move);
  if (token) await sendFullMoveStartedEmail(move, token).catch(() => undefined);
};
