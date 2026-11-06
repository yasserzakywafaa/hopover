import { PAID_TIERS, PaidTier } from "../../models/types";

import Stripe from "stripe";
import { getStripe } from "./stripeClient";

/**
 * Finds each tier's Stripe price: the default price of the active product named
 * like the tier ("Starter", "Growth", "Scale"), the same names in Sandbox and Live.
 * A price is only used when it matches PAID_TIERS (one-off, USD, same amount), so
 * the merchant is never charged something other than what the page showed.
 */
const CACHE_MS = 10 * 60_000;
let cache: { at: number; prices: Partial<Record<PaidTier, string>> } | undefined;

const usable = (price: Stripe.Price | string | null | undefined, tier: PaidTier): price is Stripe.Price =>
  typeof price === "object" &&
  price !== null &&
  price.active &&
  price.type === "one_time" &&
  price.currency === "usd" &&
  price.unit_amount === PAID_TIERS[tier].priceUsd * 100;

const load = async (stripe: Stripe): Promise<Partial<Record<PaidTier, string>>> => {
  const products = await stripe.products.list({ active: true, limit: 100, expand: ["data.default_price"] });
  const prices: Partial<Record<PaidTier, string>> = {};
  for (const tier of Object.keys(PAID_TIERS) as PaidTier[]) {
    const name = PAID_TIERS[tier].stripeProduct;
    const product = products.data.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
    if (!product) {
      console.warn(`⚠️ Stripe: no active product "${name}"; checkout uses the built-in price`);
      continue;
    }
    const price = product.default_price;
    if (!usable(price, tier)) {
      const p = price as Stripe.Price | string | null | undefined;
      const got = typeof p === "object" && p ? `${p.type} ${p.currency} ${(p.unit_amount ?? 0) / 100}` : "none";
      console.error(
        `❌ Stripe: "${product.name}" default price (${got}) doesn't match $${PAID_TIERS[tier].priceUsd} one-off USD; checkout uses the built-in price`,
      );
      continue;
    }
    prices[tier] = price.id;
  }
  return prices;
};

/** The Stripe price id for a tier, or undefined (then checkout builds the same price inline). */
export const stripePriceFor = async (tier: PaidTier): Promise<string | undefined> => {
  const stripe = getStripe();
  if (!stripe) return undefined;
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    try {
      cache = { at: Date.now(), prices: await load(stripe) };
    } catch (error) {
      console.error("❌ Stripe: couldn't list products:", (error as Error).message);
      return cache?.prices[tier];
    }
  }
  return cache.prices[tier];
};

/** Logs at startup whether every tier found its Stripe price. */
export const checkStripeTierPrices = async (): Promise<void> => {
  if (!getStripe()) return;
  const tiers = Object.keys(PAID_TIERS) as PaidTier[];
  const found = await Promise.all(tiers.map(async (tier) => [tier, await stripePriceFor(tier)] as const));
  const ok = found.filter(([, id]) => id).map(([tier]) => tier);
  console.log(`💳 Stripe tier prices: ${ok.length}/${tiers.length} matched${ok.length ? ` (${ok.join(", ")})` : ""}`);
};

/** Tests only. */
export const resetTierPriceCache = () => {
  cache = undefined;
};
