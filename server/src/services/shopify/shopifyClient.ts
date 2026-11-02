/**
 * Minimal Shopify Admin GraphQL client for stores in Swissli's own
 * organisation: tokens come from the client credentials grant (24 h), cached
 * per store and refreshed a minute before they expire.
 * https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/client-credentials-grant
 */

export const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2026-10";

export class ShopifyError extends Error {
  constructor(
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ShopifyError";
  }
}

export const isShopifyConfigured = () => Boolean(process.env.SHOPIFY_CLIENT_ID && process.env.SHOPIFY_CLIENT_SECRET);

/** Store domains in the pool (SHOPIFY_DEV_STORES, comma-separated). */
export const devStores = (): string[] =>
  (process.env.SHOPIFY_DEV_STORES ?? "")
    .split(",")
    .map((s) => s.trim().replace(/^https?:\/\//, "").replace(/\/$/, ""))
    .filter(Boolean);

const tokens = new Map<string, { token: string; scopes: string[]; expiresAt: number }>();

/**
 * Merchant stores (paid full move) use the offline token from the OAuth
 * install instead of client credentials. Registered per process by the step
 * that works on that store; never persisted here.
 */
export const useStoreToken = (shop: string, token: string, scopes: string[] = []) => {
  tokens.set(shop, { token, scopes, expiresAt: Number.MAX_SAFE_INTEGER });
};

export const getAccessToken = async (shop: string): Promise<{ token: string; scopes: string[] }> => {
  const cached = tokens.get(shop);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached;

  const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.SHOPIFY_CLIENT_ID ?? "",
      client_secret: process.env.SHOPIFY_CLIENT_SECRET ?? "",
    }),
  });
  const text = await response.text();
  if (!response.ok) {
    // Body is Shopify's error (e.g. shop_not_permitted, application_cannot_be_found); never contains our secret.
    throw new ShopifyError(`Token request for ${shop} failed (${response.status}): ${text.slice(0, 300)}`);
  }
  const data = JSON.parse(text) as { access_token: string; scope?: string; expires_in?: number };
  const entry = {
    token: data.access_token,
    scopes: (data.scope ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    expiresAt: Date.now() + (data.expires_in ?? 86_399) * 1000,
  };
  tokens.set(shop, entry);
  return entry;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One GraphQL call; retries throttling and 5xx with backoff. Throws on top-level errors. */
export const shopifyGql = async <T = any>(shop: string, query: string, variables?: Record<string, unknown>): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    const { token } = await getAccessToken(shop);
    const response = await fetch(`https://${shop}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query, variables }),
    });
    if ((response.status === 429 || response.status >= 500) && attempt < 5) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    const body = (await response.json().catch(() => ({}))) as { data?: T; errors?: any[] };
    const throttled = body.errors?.some((e) => e?.extensions?.code === "THROTTLED");
    if (throttled && attempt < 5) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (!response.ok || body.errors?.length) {
      throw new ShopifyError(
        `Shopify GraphQL error (${response.status}): ${JSON.stringify(body.errors ?? body).slice(0, 500)}`,
        body.errors,
      );
    }
    return body.data as T;
  }
};

/** Throws when a mutation returned userErrors (they're business errors, not transport ones). */
export const assertNoUserErrors = (what: string, userErrors?: { field?: string[]; message: string }[]) => {
  if (userErrors?.length) {
    throw new ShopifyError(`${what}: ${userErrors.map((e) => `${(e.field ?? []).join(".")} ${e.message}`.trim()).join("; ")}`, userErrors);
  }
};
