import { Move, ShopifyStoreToken } from "../../models/types";
import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";
import { ShopifyError, StoreToken, dropToken, isFresh, parseScopes } from "./shopifyClient";
import { decryptSecret, encryptSecret } from "../security/secretBox";

/**
 * Offline tokens of merchant stores (OAuth install). They expire after 1 hour
 * and are renewed with a refresh token that lasts 90 days and changes on every
 * renewal, so they live per store here, not on the move: two moves into the
 * same store share one pair, and a stale copy of a move cannot bring an old one back.
 * https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/offline-access-tokens
 */

/** Shopify's answer to a code exchange, a migration or a refresh. */
export interface TokenGrant {
  token: string;
  refreshToken: string;
  scopes: string[];
  expiresAt: Date;
  refreshExpiresAt: Date;
}

/** Only a new install by the merchant can fix this one. */
export class StoreDisconnectedError extends ShopifyError {
  constructor(shop: string) {
    super(`Shopify no longer accepts our access to ${shop}. The merchant needs to connect the store again on their move page; the move then continues by itself.`);
    this.name = "StoreDisconnectedError";
  }
}

const OFFLINE_TOKEN = "urn:shopify:params:oauth:token-type:offline-access-token";

const tokens = () => getCollection<ShopifyStoreToken>(DBCollectionsEnum.shopifyTokens);
const moves = () => getCollection<Move>(DBCollectionsEnum.moves);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * POST to the store's token endpoint. A lost answer, 429 or 5xx is tried again
 * with the same values (Shopify keeps the old refresh token usable for that).
 */
const requestGrant = async (shop: string, params: Record<string, string>, what: string): Promise<TokenGrant> => {
  for (let attempt = 1; ; attempt++) {
    let response: Response;
    let text: string;
    try {
      response = await fetch(`https://${shop}/admin/oauth/access_token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({
          client_id: process.env.SHOPIFY_CLIENT_ID ?? "",
          client_secret: process.env.SHOPIFY_CLIENT_SECRET ?? "",
          ...params,
        }),
      });
      text = await response.text();
    } catch (error) {
      if (attempt >= 3) throw new ShopifyError(`${what} for ${shop} failed: ${(error as Error).message}`);
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (!response.ok) {
      if (/"(invalid_grant|invalid_subject_token)"/.test(text)) throw new StoreDisconnectedError(shop);
      throw new ShopifyError(`${what} for ${shop} failed (${response.status}): ${text.slice(0, 200)}`);
    }
    const data = JSON.parse(text) as {
      access_token?: string;
      scope?: string;
      expires_in?: number;
      refresh_token?: string;
      refresh_token_expires_in?: number;
    };
    if (!data.access_token || !data.refresh_token || !data.expires_in) {
      throw new ShopifyError(`${what} for ${shop}: Shopify did not return an expiring token`);
    }
    return {
      token: data.access_token,
      refreshToken: data.refresh_token,
      scopes: parseScopes(data.scope),
      expiresAt: new Date(Date.now() + data.expires_in * 1000),
      refreshExpiresAt: new Date(Date.now() + (data.refresh_token_expires_in ?? 7_776_000) * 1000),
    };
  }
};

/** Authorization code grant: the merchant just approved the install. */
export const exchangeCode = (shop: string, code: string) => requestGrant(shop, { code, expiring: "1" }, "Code exchange");

const refreshGrant = (shop: string, refreshToken: string) =>
  requestGrant(shop, { grant_type: "refresh_token", refresh_token: refreshToken }, "Token refresh");

/** Swaps a token from before expiring tokens for an expiring pair. Shopify then retires the old one. */
const migrateGrant = (shop: string, oldToken: string) =>
  requestGrant(
    shop,
    {
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      subject_token: oldToken,
      subject_token_type: OFFLINE_TOKEN,
      requested_token_type: OFFLINE_TOKEN,
      expiring: "1",
    },
    "Token migration",
  );

/** A renewal never changes the scopes: keep the known ones if Shopify leaves them out. */
const withScopes = (grant: TokenGrant, known: string[] = []): TokenGrant => (grant.scopes.length ? grant : { ...grant, scopes: known });

const toRecord = (grant: TokenGrant): Omit<ShopifyStoreToken, "_id"> => ({
  accessTokenEnc: encryptSecret(grant.token),
  refreshTokenEnc: encryptSecret(grant.refreshToken),
  scopes: grant.scopes,
  expiresAt: grant.expiresAt,
  refreshExpiresAt: grant.refreshExpiresAt,
  updatedAt: new Date(),
});

const toStoreToken = (record: Omit<ShopifyStoreToken, "_id">): StoreToken => ({
  token: decryptSecret(record.accessTokenEnc),
  scopes: record.scopes,
  expiresAt: record.expiresAt.getTime(),
});

/** Tokens saved on moves before this collection existed. */
const dropLegacyTokens = (shop: string) =>
  moves().updateMany({ "target.shop": shop, "target.accessTokenEnc": { $exists: true } }, { $unset: { "target.accessTokenEnc": "" } });

/** A new install replaces whatever we had for the store. */
export const saveMerchantToken = async (shop: string, grant: TokenGrant) => {
  await tokens().updateOne({ _id: shop }, { $set: toRecord(grant) }, { upsert: true });
  await dropLegacyTokens(shop);
  dropToken(shop);
};

/** Shopify's shop/redact: we keep no access to the store. */
export const deleteMerchantToken = async (shop: string) => {
  await tokens().deleteOne({ _id: shop });
  await dropLegacyTokens(shop);
  dropToken(shop);
};

const storedToken = async (shop: string): Promise<StoreToken | undefined> => {
  const record = await tokens().findOne({ _id: shop });
  return record ? toStoreToken(record) : undefined;
};

/** The startup swap and a step may ask at the same time: one swap per store. */
const swaps = new Map<string, Promise<StoreToken>>();
const migrateLegacyToken = (shop: string): Promise<StoreToken> => {
  let swap = swaps.get(shop);
  if (!swap) {
    swap = swapLegacyToken(shop).finally(() => swaps.delete(shop));
    swaps.set(shop, swap);
  }
  return swap;
};

const swapLegacyToken = async (shop: string): Promise<StoreToken> => {
  const move = await moves().findOne({ "target.shop": shop, "target.accessTokenEnc": { $exists: true } }, { sort: { "target.connectedAt": -1 } });
  if (!move?.target?.accessTokenEnc) {
    // Swapped between our two reads: the pair is saved before the old token goes.
    const saved = await storedToken(shop);
    if (saved) return saved;
    throw new StoreDisconnectedError(shop);
  }
  let grant: TokenGrant;
  try {
    grant = withScopes(await migrateGrant(shop, decryptSecret(move.target.accessTokenEnc)), move.target.scopes);
  } catch (error) {
    if (!(error instanceof StoreDisconnectedError)) throw error;
    // Another container (a deploy runs two for a moment) may have swapped it and still be saving the pair.
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await sleep(500);
      const saved = await storedToken(shop);
      if (saved) return saved;
    }
    throw error;
  }
  await saveMerchantToken(shop, grant);
  console.log(`🔑 ${shop}: stored token moved to an expiring one`);
  return { token: grant.token, scopes: grant.scopes, expiresAt: grant.expiresAt.getTime() };
};

/**
 * A working token for a merchant store: the stored one, or a renewed one when
 * it is about to expire or Shopify just refused it (`rejected`).
 */
export const merchantToken = async (shop: string, rejected?: string): Promise<StoreToken> => {
  const record = await tokens().findOne({ _id: shop });
  if (!record) return migrateLegacyToken(shop);
  const current = toStoreToken(record);
  if (isFresh(current) && current.token !== rejected) return current;

  let grant: TokenGrant;
  try {
    grant = withScopes(await refreshGrant(shop, decryptSecret(record.refreshTokenEnc)), record.scopes);
  } catch (error) {
    if (!(error instanceof StoreDisconnectedError)) throw error;
    // Another process may have renewed it (or the merchant reconnected) while we asked.
    const latest = await tokens().findOne({ _id: shop });
    if (latest && latest.refreshTokenEnc !== record.refreshTokenEnc) return toStoreToken(latest);
    await tokens().deleteOne({ _id: shop, refreshTokenEnc: record.refreshTokenEnc });
    throw error;
  }
  // Saved before use, and only over the pair we renewed: never over a newer one.
  const next = toRecord(grant);
  const saved = await tokens().updateOne({ _id: shop, refreshTokenEnc: record.refreshTokenEnc }, { $set: next });
  if (saved.matchedCount) return toStoreToken(next);
  const latest = await tokens().findOne({ _id: shop });
  if (!latest) throw new StoreDisconnectedError(shop);
  return toStoreToken(latest);
};

/** At startup: no non-expiring token stays behind, so the "Admin API token expiry" switch is safe to turn on. */
export const migrateLegacyTokens = async () => {
  const shops = (await moves().distinct("target.shop", { "target.accessTokenEnc": { $exists: true } })) as string[];
  let failed = 0;
  for (const shop of shops) {
    try {
      // A pair already stored for the shop is newer than what the move still carries.
      if (await tokens().findOne({ _id: shop })) await dropLegacyTokens(shop);
      else await migrateLegacyToken(shop);
    } catch (error) {
      failed++;
      console.error(`🔑 ${shop}: token not moved to an expiring one:`, (error as Error).message);
    }
  }
  console.log(`🔑 Shopify tokens: ${shops.length - failed} of ${shops.length} old non-expiring tokens replaced`);
};
