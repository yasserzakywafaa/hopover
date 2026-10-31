import Stripe from "stripe";

import CONFIG from "../../config";

const { IS_PROD } = CONFIG;

export const stripeKeys = {
  secretKey: IS_PROD ? CONFIG.STRIPE_LIVE_SECRET_KEY : CONFIG.STRIPE_TEST_SECRET_KEY,
  publishableKey: IS_PROD ? CONFIG.STRIPE_LIVE_PUB_KEY : CONFIG.STRIPE_TEST_PUB_KEY,
  webhookSecret: IS_PROD
    ? CONFIG.STRIPE_LIVE_WEBHOOK_SECRET
    : CONFIG.STRIPE_TEST_WEBHOOK_SECRET,
};

/** Stripe is optional: without a secret key the API runs with payments disabled. */
export const isStripeConfigured = Boolean(stripeKeys.secretKey);

let stripe: Stripe | null = null;

export const getStripe = (): Stripe | null => {
  if (!isStripeConfigured) return null;
  stripe ??= new Stripe(stripeKeys.secretKey!, { typescript: true });
  return stripe;
};

if (!isStripeConfigured) {
  console.warn("⚠️ Stripe not configured: payments disabled");
}
