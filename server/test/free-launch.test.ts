import assert from "node:assert/strict";
import { test } from "node:test";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { freeMoveBlocker, freeMovesLimit, sourceHostOf, toOfferStatus, FREE_MAX_PRODUCTS, LAUNCH_DISCOUNT_USD } = require("../src/services/promo/freeLaunch");

const move = (products: number, extra: Record<string, unknown> = {}) =>
  ({ status: "preview_ready", summary: { found: { products } }, ...extra }) as never;

test("only finished previews of Starter-size stores can take a free spot", () => {
  assert.equal(freeMoveBlocker(move(33)), null);
  assert.equal(freeMoveBlocker(move(1000)), null);
  assert.equal(freeMoveBlocker(move(1001)), "too_big");
  assert.equal(freeMoveBlocker(move(20001)), "too_big");
  assert.equal(freeMoveBlocker(move(33, { status: "running" })), "not_ready");
  assert.equal(freeMoveBlocker(move(33, { payment: { status: "paid" } })), "already_paid");
  assert.equal(freeMoveBlocker({ status: "preview_ready" } as never), "not_ready");
  // Hidden products seen by the product source count too.
  assert.equal(freeMoveBlocker(move(990, { productSource: { kind: "csv", productsInSource: 1040 } })), "too_big");
});

test("the offer never shows more spots than the limit, nor fewer than zero", () => {
  assert.deepEqual(toOfferStatus(100, 0), { active: true, limit: 100, claimed: 0, remaining: 100, freeMaxProducts: 1000, discountUsd: 49 });
  assert.equal(toOfferStatus(100, 99).remaining, 1);
  assert.equal(toOfferStatus(100, 100).active, false);
  assert.deepEqual(toOfferStatus(100, 105), { active: false, limit: 100, claimed: 100, remaining: 0, freeMaxProducts: 1000, discountUsd: 49 });
  assert.equal(toOfferStatus(0, 0).active, false);
  assert.equal(FREE_MAX_PRODUCTS, 1000);
  assert.equal(LAUNCH_DISCOUNT_USD, 49);
});

test("FREE_MOVES_LIMIT: off unless set; 0 or junk keeps it off", () => {
  const before = process.env.FREE_MOVES_LIMIT;
  delete process.env.FREE_MOVES_LIMIT;
  assert.equal(freeMovesLimit(), 0);
  process.env.FREE_MOVES_LIMIT = "100";
  assert.equal(freeMovesLimit(), 100);
  process.env.FREE_MOVES_LIMIT = "10";
  assert.equal(freeMovesLimit(), 10);
  process.env.FREE_MOVES_LIMIT = "0";
  assert.equal(freeMovesLimit(), 0);
  process.env.FREE_MOVES_LIMIT = "lots";
  assert.equal(freeMovesLimit(), 0);
  if (before === undefined) delete process.env.FREE_MOVES_LIMIT;
  else process.env.FREE_MOVES_LIMIT = before;
});

test("one free move per store, www or not", () => {
  assert.equal(sourceHostOf("https://www.JarsOfDust.com"), "jarsofdust.com");
  assert.equal(sourceHostOf("https://jarsofdust.com/shop"), "jarsofdust.com");
  assert.equal(sourceHostOf("https://shop.jarsofdust.com"), "shop.jarsofdust.com");
});
