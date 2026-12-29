import { createHmac, timingSafeEqual } from "crypto";

import CONFIG from "../../config";
import { REQUIRED_SCOPES } from "../pipeline/mover/mover";

/**
 * Authorization code grant for merchant stores (paid full move): the merchant
 * installs the Hopover app on their own store; merchantTokens.ts swaps the
 * code for an offline token and keeps it working.
 * https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/authorization-code-grant
 */

/** "Name", "name.myshopify.com", "https://name.myshopify.com/admin", "admin.shopify.com/store/name" → "name.myshopify.com". */
export const normaliseShop = (input: string): string | null => {
  const raw = (input ?? "").trim().toLowerCase();
  if (!raw) return null;
  const admin = raw.match(/admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/);
  const name = admin ? admin[1] : raw.replace(/^https?:\/\//, "").split("/")[0].replace(/\.myshopify\.com$/, "");
  return /^[a-z0-9][a-z0-9-]{1,60}$/.test(name) ? `${name}.myshopify.com` : null;
};

export const callbackUrl = () => `${CONFIG.SERVER_URL}/api/v1/shopify/callback`;

export const authorizeUrl = (shop: string, state: string) => {
  const params = new URLSearchParams({
    client_id: process.env.SHOPIFY_CLIENT_ID ?? "",
    scope: REQUIRED_SCOPES.join(","),
    redirect_uri: callbackUrl(),
    state,
  });
  return `https://${shop}/admin/oauth/authorize?${params}`;
};

/** Shopify signs the callback query: hex HMAC-SHA256 of the sorted params (without hmac) with the app secret. */
export const verifyShopifyHmac = (query: Record<string, string | string[] | undefined>, secret = process.env.SHOPIFY_CLIENT_SECRET ?? ""): boolean => {
  const hmac = typeof query.hmac === "string" ? query.hmac : "";
  if (!hmac || !secret) return false;
  const message = Object.keys(query)
    .filter((k) => k !== "hmac" && k !== "signature")
    .sort()
    .map((k) => `${k}=${Array.isArray(query[k]) ? (query[k] as string[]).join(",") : query[k]}`)
    .join("&");
  const expected = createHmac("sha256", secret).update(message).digest("hex");
  return hmac.length === expected.length && timingSafeEqual(Buffer.from(hmac), Buffer.from(expected));
};
