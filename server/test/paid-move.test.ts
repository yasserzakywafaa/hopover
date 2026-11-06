import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

process.env.STRIPE_TEST_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_TEST_WEBHOOK_SECRET = "whsec_test_secret";
process.env.SHOPIFY_CLIENT_SECRET = "shpss_test";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decryptSecret, encryptSecret, signPayload, verifyPayload } = require("../src/services/security/secretBox");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { normaliseShop, verifyShopifyHmac } = require("../src/services/shopify/oauth");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { offerFor, fullMissing } = require("../src/services/moves/moveService");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { parseWebhook } = require("../src/services/payments/checkout");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Stripe = require("stripe");

test("secrets round-trip and are not readable", () => {
  const box = encryptSecret("shpat_abc123");
  assert.ok(!box.includes("shpat_abc123"));
  assert.equal(decryptSecret(box), "shpat_abc123");
  assert.notEqual(encryptSecret("x"), encryptSecret("x"));
  const tampered = box.slice(0, -3) + (box.endsWith("A") ? "B" : "A") + box.slice(-2);
  assert.throws(() => decryptSecret(tampered));
});

test("signed state: valid, tampered, expired", () => {
  const s = signPayload({ moveId: "m1" }, 60_000);
  assert.equal(verifyPayload(s)?.moveId, "m1");
  assert.equal(verifyPayload(s.replace(/^./, "x")), null);
  assert.equal(verifyPayload(signPayload({ moveId: "m1" }, -1)), null);
});

test("shop names are normalised and checked", () => {
  assert.equal(normaliseShop("Jars-Of-Dust"), "jars-of-dust.myshopify.com");
  assert.equal(normaliseShop("https://jars-of-dust.myshopify.com/admin"), "jars-of-dust.myshopify.com");
  assert.equal(normaliseShop("admin.shopify.com/store/jars-of-dust/products"), "jars-of-dust.myshopify.com");
  assert.equal(normaliseShop("evil.com/x"), null);
  assert.equal(normaliseShop("a b"), null);
  assert.equal(normaliseShop(""), null);
});

test("Shopify callback HMAC", () => {
  const params: Record<string, string> = { code: "abc", shop: "x.myshopify.com", state: "s", timestamp: "1700000000" };
  const message = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  const hmac = createHmac("sha256", "shpss_test").update(message).digest("hex");
  assert.equal(verifyShopifyHmac({ ...params, hmac }), true);
  assert.equal(verifyShopifyHmac({ ...params, shop: "y.myshopify.com", hmac }), false);
  assert.equal(verifyShopifyHmac(params), false);
});

test("offer follows the pricing page limits", () => {
  const move = (products: number) => ({ summary: { found: { products } } }) as never;
  const starter = { tier: "starter", priceUsd: 49, originalUsd: 99, maxProducts: 1000 };
  const growth = { tier: "growth", priceUsd: 99, originalUsd: 199, maxProducts: 5000 };
  const scale = { tier: "scale", priceUsd: 499, originalUsd: 999, maxProducts: 20000 };
  assert.deepEqual(offerFor(move(33)), { ...starter, products: 33 });
  assert.deepEqual(offerFor(move(1000)), { ...starter, products: 1000 });
  assert.deepEqual(offerFor(move(1001)), { ...growth, products: 1001 });
  assert.deepEqual(offerFor(move(5000)), { ...growth, products: 5000 });
  assert.deepEqual(offerFor(move(5001)), { ...scale, products: 5001 });
  assert.deepEqual(offerFor(move(20000)), { ...scale, products: 20000 });
  assert.deepEqual(offerFor(move(20001)), { quote: true, products: 20001 });
  // A product source that saw hidden products decides the plan.
  assert.equal(offerFor({ summary: { found: { products: 990 } }, productSource: { kind: "csv", productsInSource: 1040 } } as never)?.tier, "growth");
  assert.deepEqual(fullMissing({} as never), ["payment", "store"]);
  assert.deepEqual(fullMissing({ payment: { status: "paid" }, target: { connectedAt: new Date() } } as never), []);
});

test("Stripe webhook signature is enforced", () => {
  const payload = JSON.stringify({ id: "evt_1", object: "event", type: "checkout.session.completed", data: { object: { id: "cs_1" } } });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" });
  assert.equal(parseWebhook(Buffer.from(payload), header).type, "checkout.session.completed");
  assert.throws(() => parseWebhook(Buffer.from(payload), "t=1,v1=bad"));
  assert.throws(() => parseWebhook(Buffer.from(payload.replace("cs_1", "cs_2")), header));
});
