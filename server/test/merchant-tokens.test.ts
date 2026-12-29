import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, test } from "node:test";

import { FakeCollection, fakeCollection } from "./fakeMongo";

process.env.SHOPIFY_CLIENT_ID = "client";
process.env.SHOPIFY_CLIENT_SECRET = "secret";

const HOUR = 3_600_000;
const SHOP = "merchant.myshopify.com";

const db: Record<string, FakeCollection> = {};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const mongo = require("../src/models/mongoDb");
mongo.getCollection = (name: string) => (db[name] ??= fakeCollection());
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { encryptSecret, decryptSecret } = require("../src/services/security/secretBox");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const client = require("../src/services/shopify/shopifyClient");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const merchant = require("../src/services/shopify/merchantTokens");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { REQUIRED_SCOPES } = require("../src/services/pipeline/mover/mover");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PRIVACY_TOPICS } = require("../src/services/shopify/privacy");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const END_POINTS = require("../src/models/endpoints").default;

/** A Shopify that knows which tokens are valid and rotates refresh tokens. */
const shopify = { refusal: 401, refuseAll: false, valid: new Set<string>(), swapped: new Set<string>(), refresh: "", n: 0, requests: [] as Record<string, string>[], onToken: undefined as undefined | (() => void | Promise<void>) };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
globalThis.fetch = (async (url: string, init: any) => {
  if (url.endsWith("/graphql.json")) {
    return !shopify.refuseAll && shopify.valid.has(init.headers["X-Shopify-Access-Token"]) ? json({ data: { shop: { name: "Merchant" } } }) : json({ errors: "[API] Invalid API key or access token" }, shopify.refusal);
  }
  const { client_secret: _secret, ...body } = Object.fromEntries(init.body as URLSearchParams);
  shopify.requests.push(body);
  await shopify.onToken?.();
  if (body.grant_type === "client_credentials") {
    shopify.valid.add("shpat_pool");
    return json({ access_token: "shpat_pool", scope: "write_products", expires_in: 86_399 });
  }
  if (body.grant_type === "refresh_token" && body.refresh_token !== shopify.refresh) return json({ error: "invalid_grant" }, 401);
  if (body.subject_token && shopify.swapped.has(body.subject_token)) return json({ error: "invalid_subject_token" }, 400);
  if (body.subject_token) shopify.swapped.add(body.subject_token);
  const n = ++shopify.n;
  shopify.refresh = `shprt_${n}`;
  shopify.valid = new Set([`shpat_${n}`]);
  return json({ access_token: `shpat_${n}`, refresh_token: shopify.refresh, scope: "write_products", expires_in: 3600, refresh_token_expires_in: 7_776_000 });
}) as never;

const tokens = () => mongo.getCollection("shopifyTokens");
const moves = () => mongo.getCollection("moves");
const store = (token: string, refresh: string, expiresIn: number) =>
  tokens().docs.push({
    _id: SHOP,
    accessTokenEnc: encryptSecret(token),
    refreshTokenEnc: encryptSecret(refresh),
    scopes: ["write_products"],
    expiresAt: new Date(Date.now() + expiresIn),
    refreshExpiresAt: new Date(Date.now() + 90 * 24 * HOUR),
  });
const call = () => client.shopifyGql(SHOP, "{ shop { name } }");

beforeEach(() => {
  for (const collection of Object.values(db)) collection.docs.length = 0;
  Object.assign(shopify, { refusal: 401, refuseAll: false, valid: new Set(), swapped: new Set(), refresh: "", n: 0, requests: [], onToken: undefined });
  client.dropToken(SHOP);
  client.useTokenSource(SHOP, merchant.merchantToken);
});

test("a new install asks for an expiring token and stores the pair encrypted", async () => {
  const grant = await merchant.exchangeCode(SHOP, "code1");
  assert.deepEqual(shopify.requests, [{ client_id: "client", code: "code1", expiring: "1" }]);
  await merchant.saveMerchantToken(SHOP, grant);
  const [record] = tokens().docs;
  assert.ok(!JSON.stringify(record).includes("shpat_") && !JSON.stringify(record).includes("shprt_"));
  assert.equal(decryptSecret(record.refreshTokenEnc), "shprt_1");
  assert.deepEqual(await call(), { shop: { name: "Merchant" } });
  assert.equal(shopify.requests.length, 1);
});

test("an expired token is renewed and the call succeeds; the new refresh token is kept", async () => {
  store("shpat_old", "shprt_old", -HOUR);
  shopify.refresh = "shprt_old";
  assert.deepEqual(await call(), { shop: { name: "Merchant" } });
  assert.deepEqual(shopify.requests, [{ client_id: "client", grant_type: "refresh_token", refresh_token: "shprt_old" }]);
  assert.equal(decryptSecret(tokens().docs[0].refreshTokenEnc), "shprt_1");
  assert.ok(tokens().docs[0].expiresAt.getTime() > Date.now() + 50 * 60_000);
});

test("a token Shopify refuses before its time is renewed once", async () => {
  store("shpat_revoked", "shprt_old", HOUR);
  shopify.refresh = "shprt_old";
  assert.deepEqual(await call(), { shop: { name: "Merchant" } });
  assert.equal(shopify.requests.length, 1);
});

test("calls at the same time share one renewal", async () => {
  store("shpat_old", "shprt_old", -HOUR);
  shopify.refresh = "shprt_old";
  await Promise.all([call(), call(), call()]);
  assert.equal(shopify.requests.length, 1);
});

test("a pair renewed by another process is used, not overwritten", async () => {
  store("shpat_old", "shprt_old", -HOUR);
  shopify.refresh = "shprt_old";
  shopify.onToken = () => {
    shopify.onToken = undefined;
    shopify.refresh = "shprt_other";
    shopify.valid = new Set(["shpat_other"]);
    tokens().docs.length = 0;
    store("shpat_other", "shprt_other", HOUR);
  };
  assert.deepEqual(await call(), { shop: { name: "Merchant" } });
  assert.equal(decryptSecret(tokens().docs[0].refreshTokenEnc), "shprt_other");
});

test("a refresh token Shopify no longer takes means: connect again", async () => {
  store("shpat_old", "shprt_gone", -HOUR);
  shopify.refresh = "shprt_else";
  await assert.rejects(call(), merchant.StoreDisconnectedError);
  assert.equal(tokens().docs.length, 0);
});

test("old non-expiring tokens are swapped at startup and leave the moves", async () => {
  const target = { shop: SHOP, via: "oauth", accessTokenEnc: encryptSecret("shpat_forever"), scopes: ["write_products"] };
  moves().docs.push({ _id: "m1", target }, { _id: "m2", target: { ...target } });
  await merchant.migrateLegacyTokens();
  assert.deepEqual(shopify.requests, [
    {
      client_id: "client",
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      subject_token: "shpat_forever",
      subject_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
      requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
      expiring: "1",
    },
  ]);
  assert.ok(moves().docs.every((m: any) => !("accessTokenEnc" in m.target)));
  assert.deepEqual(await call(), { shop: { name: "Merchant" } });
});

const legacyMove = () => moves().docs.push({ _id: "m1", target: { shop: SHOP, via: "oauth", accessTokenEnc: encryptSecret("shpat_forever"), scopes: ["write_products"] } });

test("the startup swap and a move at the same time swap an old token once", async () => {
  legacyMove();
  const [, answer] = await Promise.all([merchant.migrateLegacyTokens(), call()]);
  assert.deepEqual(answer, { shop: { name: "Merchant" } });
  assert.equal(shopify.requests.length, 1);
});

test("an old token another container just swapped is not reported as disconnected", async () => {
  legacyMove();
  shopify.swapped.add("shpat_forever");
  shopify.valid = new Set(["shpat_other"]);
  // The other container saves its pair a moment after Shopify refused ours.
  shopify.onToken = () => void setTimeout(() => store("shpat_other", "shprt_other", HOUR), 200);
  assert.deepEqual(await call(), { shop: { name: "Merchant" } });
  assert.equal(decryptSecret(tokens().docs[0].refreshTokenEnc), "shprt_other");
});

test("an old token Shopify refuses with no new pair stored means: connect again", async () => {
  legacyMove();
  shopify.swapped.add("shpat_forever");
  await assert.rejects(call(), merchant.StoreDisconnectedError);
});

test("a 403 is renewed and tried once more, not for ever", async () => {
  shopify.refusal = 403;
  store("shpat_revoked", "shprt_old", HOUR);
  shopify.refresh = "shprt_old";
  assert.deepEqual(await call(), { shop: { name: "Merchant" } });
  assert.equal(shopify.requests.length, 1);

  shopify.requests = [];
  shopify.refuseAll = true;
  await assert.rejects(call(), /403/);
  assert.equal(shopify.requests.length, 1);
});

test("preview stores keep using client credentials", async () => {
  assert.equal((await client.getAccessToken("pool.myshopify.com")).token, "shpat_pool");
  assert.deepEqual(shopify.requests, [{ client_id: "client", grant_type: "client_credentials" }]);
});

test("shopify.app.toml asks for the scopes the mover needs and declares network access", () => {
  const toml = readFileSync(path.join(__dirname, "../shopify.app.toml"), "utf8");
  assert.deepEqual(toml.match(/^scopes = "(.*)"$/m)![1].split(",").sort(), [...REQUIRED_SCOPES].sort());
  assert.match(toml, /^\[network_access\]\nallowed_sources = \[/m);
});

test("shopify.app.toml subscribes the three privacy topics to our endpoint", () => {
  const toml = readFileSync(path.join(__dirname, "../shopify.app.toml"), "utf8");
  const [, topics, uri] = toml.match(/^\[\[webhooks\.subscriptions\]\]\ncompliance_topics = (\[.*\])\nuri = "(.*)"$/m)!;
  assert.deepEqual(JSON.parse(topics), PRIVACY_TOPICS);
  assert.equal(uri, `https://api.hopover.net${END_POINTS.SHOPIFY.WEBHOOKS}`);
});
