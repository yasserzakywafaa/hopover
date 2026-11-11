import { moveRef, trackOnce } from "src/shared/utils/ga4";

import { PublicMove } from "src/shared/types/move";
import { useEffect } from "react";

/**
 * Funnel steps the status page reaches on its own (no click), each sent once
 * per move and browser session: the store opened early, the preview finished,
 * the payment came back confirmed.
 */
export const useMoveFunnelEvents = (token: string, move: PublicMove | null, paidOnReturn: boolean) => {
  const ref = moveRef(token);
  const storeOpen = Boolean(move?.preview && move.previewFilling);
  const ready = move?.status === "preview_ready" && Boolean(move.preview);
  const payment = move?.payment;

  useEffect(() => {
    if (storeOpen) trackOnce(`store_open:${ref}`, "preview_store_open", { move_ref: ref });
  }, [storeOpen, ref]);

  useEffect(() => {
    if (ready) trackOnce(`ready:${ref}`, "preview_ready", { move_ref: ref, fidelity: move?.summary?.fidelity?.score });
  }, [ready, ref]);

  useEffect(() => {
    if (!paidOnReturn || payment?.status !== "paid") return;
    // GA4 recommended event; transaction_id lets GA drop a duplicate.
    trackOnce(`purchase:${ref}`, "purchase", {
      transaction_id: ref,
      value: payment.amountTotal / 100,
      currency: payment.currency.toUpperCase(),
      plan: payment.tier,
    });
  }, [paidOnReturn, payment?.status, ref]);

  const freeDone = Boolean(payment?.free) && move?.status === "moved";
  useEffect(() => {
    if (freeDone) trackOnce(`free_done:${ref}`, "free_move_complete", { move_ref: ref, promo: "launch" });
  }, [freeDone, ref]);
};
