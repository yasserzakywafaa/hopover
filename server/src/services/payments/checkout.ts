import { Move, PAID_TIERS, PaidTier } from "../../models/types";
import { getStripe, isStripeConfigured, stripeKeys } from "./stripeClient";

import CONFIG from "../../config";
import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { offerFor } from "../moves/moveService";
import { stripePriceFor } from "./tierPrices";

export class PaymentError extends Error {
  constructor(
    public readonly code: "payments_not_configured" | "not_ready" | "quote_needed" | "already_paid",
    public readonly status: number,
  ) {
    super(code);
  }
}

const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** One-off Stripe Checkout for the plan this store needs: the Stripe price when it matches, else the same price inline (USD). */
export const createCheckout = async (
  move: Move & { _id: ObjectId },
  token: string,
): Promise<{ url: string; sessionId: string; tier: PaidTier; amountTotal: number }> => {
  const stripe = getStripe();
  if (!isStripeConfigured || !stripe) throw new PaymentError("payments_not_configured", 503);
  if (move.payment?.status === "paid") throw new PaymentError("already_paid", 409);
  if (move.status !== "preview_ready") throw new PaymentError("not_ready", 409);
  const offer = offerFor(move);
  if (!offer || "quote" in offer) throw new PaymentError("quote_needed", 409);

  const tier = PAID_TIERS[offer.tier];
  const amountTotal = tier.priceUsd * 100;
  const stripePrice = await stripePriceFor(offer.tier);
  const label = `Hopover ${tier.stripeProduct}: move ${host(move.sourceUrl)} to Shopify`;
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: move.email,
    client_reference_id: move._id.toHexString(),
    metadata: { moveId: move._id.toHexString(), tier: offer.tier, store: host(move.sourceUrl), products: String(offer.products) },
    payment_intent_data: { metadata: { moveId: move._id.toHexString(), tier: offer.tier }, description: label },
    line_items: [
      stripePrice
        ? { quantity: 1, price: stripePrice }
        : {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: amountTotal,
              product_data: { name: label, description: `Up to ${tier.maxProducts.toLocaleString("en-US")} products, design included.` },
            },
          },
    ],
    success_url: `${CONFIG.APP_URL}/m/${token}?paid=1`,
    cancel_url: `${CONFIG.APP_URL}/m/${token}`,
  });
  if (!session.url) throw new Error("Stripe returned no checkout URL");
  return { url: session.url, sessionId: session.id, tier: offer.tier, amountTotal };
};

/** Verifies and parses a webhook (raw body). Throws on a bad signature. */
export const parseWebhook = (rawBody: Buffer, signature: string | undefined): Stripe.Event => {
  const stripe = getStripe();
  if (!stripe || !stripeKeys.webhookSecret) throw new PaymentError("payments_not_configured", 503);
  return stripe.webhooks.constructEvent(rawBody, signature ?? "", stripeKeys.webhookSecret);
};
