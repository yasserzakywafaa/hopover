import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { AddressInfo } from "node:net";
import { ObjectId } from "mongodb";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createHmac } from "node:crypto";
import express from "express";
import { tmpdir } from "node:os";
import path from "node:path";

import { FakeCollection, fakeCollection } from "./fakeMongo";

const SECRET = "app-secret";
process.env.SHOPIFY_CLIENT_ID = "client";
process.env.SHOPIFY_CLIENT_SECRET = SECRET;
// Never a real bucket, whatever the machine's environment or .env says.
for (const name of ["REGION", "ACCESS_KEY", "SECRET_KEY"]) process.env[`HOST_AWS_${name}`] = "";
process.env.LOCAL_OBJECT_DIR = mkdtempSync(path.join(tmpdir(), "hopover-privacy-"));

// The app's log lines can break Node's test runner output ("Unable to deserialize cloned data").
for (const method of ["log", "warn", "error"] as const) console[method] = () => undefined;
const HOUR = 3_600_000;
const SHOP = "merchant.myshopify.com";
const OTHER = "other.myshopify.com";
const POOL = "pool.myshopify.com";

const db: Record<string, FakeCollection> = {};
/* eslint-disable @typescript-eslint/no-require-imports */
const mongo = require("../src/models/mongoDb");
mongo.getCollection = (name: string) => (db[name] ??= fakeCollection());
const agendaService = require("../src/services/agenda/agendaService");
const jobs: { name: string; data: any }[] = [];
const cancelled: any[] = [];
let agendaDown = false;
agendaService.getAgenda = () => ({
  now: async (name: string, data: any) => {
    if (agendaDown) throw new Error("no database");
    jobs.push({ name, data });
  },
  cancel: async (query: any) => void cancelled.push(query),
});
const wipe = require("../src/services/pipeline/mover/wipe");
const wiped: string[] = [];
let wipeFails = false;
wipe.wipePreviewStore = async (shop: string) => {
  if (wipeFails) throw new Error("Shopify is down");
  wiped.push(shop);
};
const privacy = require("../src/services/shopify/privacy");
const CONFIG = require("../src/config").default;
const { billingRecordExpiresAt } = require("../src/services/moves/moveService");
const { applyStripeEvent } = require("../src/services/moves/fullMove");
const { buildMovesQuery } = require("../src/services/admin/adminMovesService");
const { buildCustomersPipeline } = require("../src/services/admin/adminCustomersService");
const shopifyWebhookRoutes = require("../src/routes/shopifyWebhookRoutes").default;
assert.equal(require("../src/services/storage/objectStore").isS3Configured(), false);
/* eslint-enable @typescript-eslint/no-require-imports */

const col = (name: string): FakeCollection => mongo.getCollection(name);
const URL_PATH = "/api/v1/shopify/webhooks";
let base = "";
let server: ReturnType<ReturnType<typeof express>["listen"]>;

before(async () => {
  // The same order as server.ts: the webhook sees the raw body, the JSON parser comes after it.
  const app = express();
  app.use(shopifyWebhookRoutes);
  app.use(express.json());
  await new Promise<void>((done) => (server = app.listen(0, "127.0.0.1", done)));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => void server.close());

const sign = (body: string, secret = SECRET) => createHmac("sha256", secret).update(body).digest("base64");
const send = (topic: string, body: string, signature: string | null = sign(body)) =>
  fetch(base + URL_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Topic": topic, ...(signature === null ? {} : { "X-Shopify-Hmac-Sha256": signature }) },
    body,
  });
const customer = { id: 191167, email: "shopper@example.com", phone: "555-625-1199" };
const payloads: Record<string, string> = {
  "customers/data_request": JSON.stringify({ shop_id: 1, shop_domain: SHOP, orders_requested: [299938], customer, data_request: { id: 9999 } }),
  "customers/redact": JSON.stringify({ shop_id: 1, shop_domain: SHOP, customer, orders_to_redact: [299938] }),
  "shop/redact": JSON.stringify({ shop_id: 1, shop_domain: SHOP }),
};

const now = Date.now();
const step = { status: "done", attempts: 1 };
const addMove = (shop: string, extra: Record<string, unknown> = {}, target: Record<string, unknown> = {}) => {
  const _id = new ObjectId();
  col("moves").docs.push({
    _id,
    tokenHash: `hash-${_id}`,
    tokenEnc: "enc",
    email: "merchant@example.com",
    sourceUrl: "https://shop.example.com",
    requestIp: "203.0.113.7",
    tier: "preview",
    status: "moved",
    phase: "full",
    steps: { reader: step, designer: step, mover: step, checker: step },
    summary: { productSample: [{ title: "Vase" }] },
    snapshotKey: `moves/${_id}/snapshot-full.json`,
    productSource: { kind: "api", squarespaceApiKeyEnc: "enc" },
    personalDataExpiresAt: new Date(now + 14 * 24 * HOUR),
    createdAt: new Date(now - 240 * HOUR),
    updatedAt: new Date(now - 200 * HOUR),
    target: { shop, via: "oauth", scopes: ["write_products"], connectedAt: new Date(now - 230 * HOUR), themeAccessPasswordEnc: "enc", themeId: "gid://1", ...target },
    ...extra,
  });
  const folder = path.join(process.env.LOCAL_OBJECT_DIR!, `moves/${_id}`);
  mkdirSync(path.join(folder, "theme"), { recursive: true });
  writeFileSync(path.join(folder, "snapshot-full.json"), "{}");
  writeFileSync(path.join(folder, "theme/index.json"), "{}");
  return { _id, folder };
};
const paid = {
  payment: { status: "paid", tier: "growth", amountTotal: 9900, currency: "usd", via: "stripe", sessionId: "cs_1", paymentIntentId: "pi_1", paidAt: new Date(now - 235 * HOUR) },
  fullStartedAt: new Date(now - 220 * HOUR),
  fullFinishedAt: new Date(now - 219 * HOUR),
};
const free = { payment: { status: "paid", tier: "starter", amountTotal: 0, currency: "usd", via: "free_launch", paidAt: new Date(now - 235 * HOUR) } };
const stored = (id: ObjectId) => col("moves").docs.find((m) => m._id.equals(id));
const redact = (requestedAt = new Date()) => privacy.redactShop(SHOP, requestedAt);

beforeEach(() => {
  for (const collection of Object.values(db)) collection.docs.length = 0;
  jobs.length = cancelled.length = wiped.length = 0;
  agendaDown = wipeFails = false;
  process.env.SHOPIFY_CLIENT_SECRET = SECRET;
});

test("a signed webhook answers 200 for each privacy topic", async () => {
  for (const [topic, body] of Object.entries(payloads)) assert.equal((await send(topic, body)).status, 200, topic);
});

test("a missing, wrong or foreign signature answers 401 and does nothing", async () => {
  const body = payloads["shop/redact"];
  assert.equal((await send("shop/redact", body, null)).status, 401);
  assert.equal((await send("shop/redact", body, "bm90IGl0")).status, 401);
  assert.equal((await send("shop/redact", body, sign(body, "another-secret"))).status, 401);
  assert.equal((await send("shop/redact", body.replace(SHOP, OTHER), sign(body))).status, 401);
  assert.equal(jobs.length, 0);
});

test("the signature is over the raw bytes, not the parsed JSON", async () => {
  const body = `{ "shop_id":1,\n  "shop_domain": "${SHOP}", "note": "caf\\u00e9 é" }`;
  assert.equal((await send("shop/redact", body)).status, 200);
});

test("signed but unusable requests answer 400; a missing secret or database answers 500 so Shopify retries", async () => {
  assert.equal((await send("orders/create", payloads["shop/redact"])).status, 400);
  assert.equal((await send("shop/redact", "not json")).status, 400);
  assert.equal((await send("shop/redact", "null")).status, 400);
  assert.equal((await send("shop/redact", JSON.stringify({ shop_domain: "evil.example.com" }))).status, 400);
  agendaDown = true;
  assert.equal((await send("shop/redact", payloads["shop/redact"])).status, 500);
  delete process.env.SHOPIFY_CLIENT_SECRET;
  assert.equal((await send("shop/redact", payloads["shop/redact"])).status, 500);
});

test("the customer topics change nothing and never log the shopper", async (t) => {
  addMove(SHOP, paid);
  const before = JSON.stringify(col("moves").docs);
  const log = t.mock.method(console, "log", () => undefined);
  await send("customers/data_request", payloads["customers/data_request"]);
  await send("customers/redact", payloads["customers/redact"]);
  const lines = log.mock.calls.map((call) => call.arguments.join(" "));
  assert.equal(lines.filter((line) => line.includes(SHOP)).length, 2);
  assert.ok(!lines.some((line) => /shopper@|555-625|191167/.test(line)));
  assert.equal(JSON.stringify(col("moves").docs), before);
  assert.equal(jobs.length, 0);
});

test("shop/redact queues the deletion for the signed store", async () => {
  await send("shop/redact", payloads["shop/redact"]);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].name, privacy.REDACT_JOB);
  assert.equal(jobs[0].data.shop, SHOP);
});

test("shop/redact deletes tokens, credentials, files and unpaid moves, and leaves other stores alone", async () => {
  col("shopifyTokens").docs.push({ _id: SHOP }, { _id: OTHER });
  const unpaid = addMove(SHOP);
  const checkout = addMove(SHOP, { payment: { ...paid.payment, status: "pending" } });
  const bought = addMove(SHOP, paid);
  const other = addMove(OTHER, paid);
  const dev = addMove(SHOP, paid, { via: "dev-pool" });
  const untouched = JSON.stringify([stored(other._id), stored(dev._id)]);
  await redact();
  assert.deepEqual(col("shopifyTokens").docs, [{ _id: OTHER }]);
  assert.equal(stored(unpaid._id), undefined);
  assert.equal(stored(checkout._id), undefined);
  for (const { folder } of [unpaid, checkout, bought]) assert.equal(existsSync(folder), false);
  for (const { folder } of [other, dev]) assert.equal(existsSync(path.join(folder, "theme/index.json")), true);
  assert.equal(JSON.stringify([stored(other._id), stored(dev._id)]), untouched);
  assert.equal(cancelled.length, 3);
});

test("a paid move keeps exactly the billing record", async () => {
  const { _id } = addMove(SHOP, paid);
  await redact();
  const { tokenHash, updatedAt, archivedAt, ...record } = stored(_id);
  assert.notEqual(tokenHash, `hash-${_id}`);
  assert.ok(archivedAt.getTime() >= now && updatedAt instanceof Date);
  assert.deepEqual(record, {
    _id,
    target: { shop: SHOP },
    tier: "growth",
    payment: paid.payment,
    status: "moved",
    createdAt: new Date(now - 240 * HOUR),
    fullStartedAt: paid.fullStartedAt,
    fullFinishedAt: paid.fullFinishedAt,
    archiveReason: "shop_redact",
    personalDataExpiresAt: billingRecordExpiresAt(paid.payment.paidAt),
  });
});

test("free-claimed and refunded moves are archived too; the claim (email, site) goes", async () => {
  const claimed = addMove(SHOP, free);
  const refunded = addMove(SHOP, { payment: { ...paid.payment, status: "refunded" } });
  const other = addMove(OTHER, free);
  const claim = (id: ObjectId) => ({ _id: new ObjectId(), moveId: id, email: "merchant@example.com", sourceHost: "shop.example.com", status: "started" });
  col("freeClaims").docs.push(claim(claimed._id), claim(other._id));
  stored(claimed._id).fullStartedAt = new Date();
  await redact();
  assert.equal(stored(claimed._id).payment.via, "free_launch");
  assert.equal(stored(claimed._id).archiveReason, "shop_redact");
  assert.equal(stored(refunded._id).payment.status, "refunded");
  assert.deepEqual(col("freeClaims").docs.map((c) => String(c.moveId)), [String(other._id)]);
});

test("a preview store that shows the merchant's content is wiped", async () => {
  const { _id } = addMove(SHOP, paid);
  col("previewStores").docs.push({ _id: POOL, moveId: null, contentOf: _id, busyUntil: null }, { _id: "pool2.myshopify.com", moveId: null, contentOf: new ObjectId(), busyUntil: null });
  wipeFails = true;
  await assert.rejects(redact(), /Shopify is down/);
  // The job tries again: the move is archived already, the store is still marked.
  wipeFails = false;
  await redact();
  assert.deepEqual(wiped, [POOL]);
  assert.equal(col("previewStores").docs[0].contentOf, null);
  assert.equal(col("previewStores").docs[0].wipe, undefined);
});

test("a merchant who connected again after the uninstall keeps everything", async () => {
  col("shopifyTokens").docs.push({ _id: SHOP });
  const { _id, folder } = addMove(SHOP, paid, { connectedAt: new Date(now - 2 * HOUR) });
  await redact();
  assert.equal(stored(_id).email, "merchant@example.com");
  assert.equal(col("shopifyTokens").docs.length, 1);
  assert.ok(existsSync(folder));
});

test("a second shop/redact changes nothing", async () => {
  addMove(SHOP, paid);
  await redact();
  const once = JSON.stringify(col("moves").docs);
  await redact();
  assert.equal(JSON.stringify(col("moves").docs), once);
});

test("a billing record is kept 10 years from the end of the year it was booked in", async () => {
  assert.equal(CONFIG.BILLING_RECORD_RETENTION_YEARS, 10);
  const until = (iso: string) => billingRecordExpiresAt(new Date(iso)).toISOString();
  assert.equal(until("2026-01-01T09:00:00Z"), "2037-01-01T00:00:00.000Z");
  assert.equal(until("2026-12-31T22:59:59Z"), "2037-01-01T00:00:00.000Z");
  // Already 2027 in Switzerland.
  assert.equal(until("2026-12-31T23:30:00Z"), "2038-01-01T00:00:00.000Z");

  const paidAt = new Date("2026-03-05T10:00:00Z");
  const payment = { ...paid.payment, paidAt };
  const bought = addMove(SHOP, { payment });
  const refunded = addMove(SHOP, { payment: { ...payment, status: "refunded" }, updatedAt: new Date("2027-02-01T10:00:00Z") });
  await redact();
  assert.equal(stored(bought._id).personalDataExpiresAt.toISOString(), "2037-01-01T00:00:00.000Z");
  assert.equal(stored(refunded._id).personalDataExpiresAt.toISOString(), "2038-01-01T00:00:00.000Z");
});

test("a refund after archiving is recorded and keeps the record for its own 10 years", async () => {
  const { _id } = addMove(SHOP, { payment: { ...paid.payment, paidAt: new Date("2020-03-05T10:00:00Z") } });
  await redact();
  assert.equal(stored(_id).personalDataExpiresAt.toISOString(), "2031-01-01T00:00:00.000Z");
  await applyStripeEvent({ type: "charge.refunded", data: { object: { refunded: true, metadata: { moveId: String(_id) } } } });
  assert.equal(stored(_id).payment.status, "refunded");
  assert.deepEqual(stored(_id).personalDataExpiresAt, billingRecordExpiresAt(new Date()));
});

test("the moves list leaves archived records out until they are asked for, then shows both", () => {
  assert.deepEqual(buildMovesQuery({}).archivedAt, { $exists: false });
  assert.deepEqual(buildMovesQuery({ status: "moved" }).archivedAt, { $exists: false });
  assert.deepEqual(buildMovesQuery({ archived: "true" }), {});
  assert.deepEqual(buildMovesQuery({ archived: "true", status: "moved" }), { status: "moved" });
  // No phase on a billing record: "Preview" must not list it.
  assert.deepEqual(buildMovesQuery({ archived: "true", phase: "preview" }).archivedAt, { $exists: false });
  // No email either, so there is no customer to list it under.
  assert.deepEqual(buildCustomersPipeline()[0].$match, { archivedAt: { $exists: false } });
  assert.deepEqual(buildCustomersPipeline("ada@")[0].$match.archivedAt, { $exists: false });
});
