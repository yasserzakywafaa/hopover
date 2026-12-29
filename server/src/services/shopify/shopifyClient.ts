/**
 * Minimal Shopify Admin GraphQL client. Stores in Swissli's own organisation
 * get their tokens from the client credentials grant (24 h), merchant stores
 * from their install (1 h, merchantTokens.ts). Both are cached per store and
 * renewed a minute before they expire.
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

export interface StoreToken {
  token: string;
  scopes: string[];
  /** Milliseconds since 1970. */
  expiresAt: number;
}

/** Gives a working token; `rejected` is one Shopify just refused, so not that one again. */
export type TokenSource = (shop: string, rejected?: string) => Promise<StoreToken>;

const tokens = new Map<string, StoreToken>();
const sources = new Map<string, TokenSource>();
const pending = new Map<string, Promise<StoreToken>>();

/** Good for at least another minute. */
export const isFresh = (token: StoreToken) => token.expiresAt > Date.now() + 60_000;

export const parseScopes = (scope?: string) => (scope ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/**
 * Merchant stores (paid full move) use the token from their install instead
 * of client credentials. Registered per process by the step that works on
 * that store.
 */
export const useTokenSource = (shop: string, source: TokenSource) => {
  if (sources.get(shop) !== source) tokens.delete(shop);
  sources.set(shop, source);
};

export const dropToken = (shop: string) => {
  tokens.delete(shop);
};

/** Calls that need a token at the same time share one request: a refresh token must not be used twice at once. */
export const getAccessToken = async (shop: string, rejected?: string): Promise<StoreToken> => {
  const cached = tokens.get(shop);
  if (cached && isFresh(cached) && cached.token !== rejected) return cached;
  let request = pending.get(shop);
  if (!request) {
    request = (sources.get(shop) ?? clientCredentialsToken)(shop, rejected)
      .then((entry) => {
        tokens.set(shop, entry);
        return entry;
      })
      .finally(() => pending.delete(shop));
    pending.set(shop, request);
  }
  return request;
};

const clientCredentialsToken: TokenSource = async (shop) => {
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
  return {
    token: data.access_token,
    scopes: parseScopes(data.scope),
    expiresAt: Date.now() + (data.expires_in ?? 86_399) * 1000,
  };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One GraphQL call; retries throttling and 5xx with backoff, and a refused token (401, or 403 for one that never expires) once with a new one. Throws on top-level errors. */
export const shopifyGql = async <T = any>(shop: string, query: string, variables?: Record<string, unknown>): Promise<T> => {
  let rejected: string | undefined;
  for (let attempt = 1; ; attempt++) {
    const { token } = await getAccessToken(shop, rejected);
    const response = await fetch(`https://${shop}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query, variables }),
    });
    if ((response.status === 429 || response.status >= 500) && attempt < 5) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if ((response.status === 401 || response.status === 403) && !rejected) {
      rejected = token;
      continue;
    }
    const body = (await response.json().catch(() => ({}))) as { data?: T; errors?: any[] | string };
    // Outside GraphQL's own errors (401, 403, 404…) Shopify sends one string.
    const errors = Array.isArray(body.errors) ? body.errors : body.errors ? [{ message: body.errors }] : undefined;
    const throttled = errors?.some((e) => e?.extensions?.code === "THROTTLED");
    if (throttled && attempt < 5) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (!response.ok || errors?.length) {
      throw new ShopifyError(
        `Shopify GraphQL error (${response.status}): ${JSON.stringify(errors ?? body).slice(0, 500)}`,
        errors,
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
