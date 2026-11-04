import { PreviewStore, chooseStore } from "../src/services/shopify/previewPool";

import { ObjectId } from "mongodb";
import assert from "node:assert/strict";
import { test } from "node:test";

const now = new Date("2026-11-03T12:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000);
const later = (min: number) => new Date(now.getTime() + min * 60_000);
const me = new ObjectId();
const a = new ObjectId();
const b = new ObjectId();

test("a retry keeps its own store, even while busy", () => {
  const pool: PreviewStore[] = [
    { _id: "s1", moveId: a, leasedAt: ago(5), busyUntil: null },
    { _id: "s2", moveId: me, leasedAt: ago(1), busyUntil: later(30) },
  ];
  const choice = chooseStore(pool, me, now);
  assert.equal(choice.kind, "own");
  assert.equal(choice.kind === "own" && choice.store._id, "s2");
});

test("a free store comes before taking over someone's preview", () => {
  const pool: PreviewStore[] = [
    { _id: "s1", moveId: a, leasedAt: ago(500), busyUntil: null },
    { _id: "s2", moveId: null },
  ];
  assert.deepEqual(chooseStore(pool, me, now), { kind: "free", store: pool[1] });
});

test("with no free store, the idle store leased longest ago is taken over", () => {
  const pool: PreviewStore[] = [
    { _id: "s1", moveId: a, leasedAt: ago(10), busyUntil: null },
    { _id: "s2", moveId: b, leasedAt: ago(60), busyUntil: ago(1) },
  ];
  const choice = chooseStore(pool, me, now);
  assert.equal(choice.kind, "evict");
  assert.ok(choice.kind === "evict" && choice.store._id === "s2" && choice.evicted.equals(b));
});

test("busy stores are never taken: wait", () => {
  const pool: PreviewStore[] = [
    { _id: "s1", moveId: a, leasedAt: ago(10), busyUntil: later(20) },
    { _id: "s2", moveId: b, leasedAt: ago(60), busyUntil: later(1) },
  ];
  assert.deepEqual(chooseStore(pool, me, now), { kind: "wait" });
});

test("retired stores are ignored", () => {
  const pool: PreviewStore[] = [{ _id: "old", moveId: null, retired: true }];
  assert.deepEqual(chooseStore(pool, me, now), { kind: "wait" });
});

test("placeholder Theme Access passwords count as not set", async () => {
  const { isThemeAccessPassword } = await import("../src/services/shopify/themeCli");
  assert.equal(isThemeAccessPassword("shptka_REPLACE_ME"), false);
  assert.equal(isThemeAccessPassword("TODO"), false);
  assert.equal(isThemeAccessPassword(""), false);
  assert.equal(isThemeAccessPassword("shptka_0123456789abcdef0123456789abcdef"), true);
});

test("each pool store has its own storefront password; no shared fallback", async () => {
  const { storefrontPassword, parseStorePasswords, storesNamedIn } = await import("../src/services/shopify/storefrontPassword");
  const env = {
    SHOPIFY_DEV_STORE_PASSWORDS: "a.myshopify.com=pw-a, B.myshopify.com = pw=b ,c.myshopify.com=REPLACE_ME,junk",
    SHOPIFY_DEV_STORE_PASSWORD: "shared",
  } as NodeJS.ProcessEnv;
  assert.equal(storefrontPassword("a.myshopify.com", env), "pw-a");
  assert.equal(storefrontPassword("b.myshopify.com", env), "pw=b");
  assert.equal(storefrontPassword("c.myshopify.com", env), ""); // placeholder
  assert.equal(storefrontPassword("d.myshopify.com", env), ""); // not listed: the old shared variable is ignored
  assert.equal(parseStorePasswords(undefined).size, 0);
  assert.deepEqual(storesNamedIn(env.SHOPIFY_DEV_STORE_PASSWORDS), ["a.myshopify.com", "b.myshopify.com", "c.myshopify.com"]);
});

test("Theme Access passwords come only from the per-store list", async () => {
  const { themeAccessPassword } = await import("../src/services/shopify/themeCli");
  const real = "shptka_0123456789abcdef0123456789abcdef";
  const env = {
    SHOPIFY_THEME_ACCESS_PASSWORDS: `Hopover-Pool-01.myshopify.com=${real},hopover-pool-02.myshopify.com=shptka_REPLACE_ME`,
    SHOPIFY_THEME_ACCESS_PASSWORD: real,
  } as NodeJS.ProcessEnv;
  assert.equal(themeAccessPassword("hopover-pool-01.myshopify.com", env), real);
  assert.equal(themeAccessPassword("hopover-pool-02.myshopify.com", env), undefined);
  assert.equal(themeAccessPassword("hopover-pool-03.myshopify.com", env), undefined);
});

test("Shopify 5xx and dropped connections count as transient; rejected files and auth errors do not", async () => {
  const { isTransientShopifyError } = await import("../src/services/shopify/themeCli");
  assert.equal(isTransientShopifyError(new Error("shopify theme publish failed: │ The Admin GraphQL API responded unsuccessfully with the HTTP status 502 │")), true);
  assert.equal(isTransientShopifyError(new Error("HTTP status 429")), true);
  assert.equal(isTransientShopifyError(new Error("read ECONNRESET")), true);
  assert.equal(isTransientShopifyError(new Error("Shopify rejected theme files: config/settings_data.json: invalid")), false);
  assert.equal(isTransientShopifyError(new Error("HTTP status 401: Invalid API key or access token")), false);
});
