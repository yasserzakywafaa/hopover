import assert from "node:assert/strict";
import { TestContext, test } from "node:test";

import { ObjectId } from "mongodb";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { claimFreeMove, freeMoveBlocker, freeMovesLimit, sourceHostOf, sweepFreeClaims, toOfferStatus, CLAIM_HOLD_MS, FREE_MAX_PRODUCTS, LAUNCH_DISCOUNT_USD } = require("../src/services/promo/freeLaunch");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { encryptSecret } = require("../src/services/security/secretBox");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mongoDb = require("../src/models/mongoDb");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mailer = require("../src/services/email/mailer");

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

/** The claim against a small in-memory database, with the outgoing email captured. */
const claimSetup = (t: TestContext) => {
  const moveId = new ObjectId();
  const createdAt = new Date("2026-12-01T10:00:00Z");
  const doc: Record<string, unknown> = {
    _id: moveId,
    tokenEnc: encryptSecret("private-token"),
    email: "merchant@example.com",
    sourceUrl: "https://www.jarsofdust.com",
    status: "preview_ready",
    summary: { found: { products: 33 } },
    createdAt,
    personalDataExpiresAt: new Date(createdAt.getTime() + 14 * 864e5),
  };
  const update = (target: Record<string, unknown>, change: { $set?: object; $unset?: object }) => {
    Object.assign(target, change.$set);
    Object.keys(change.$unset ?? {}).forEach((key) => delete target[key]);
    return { modifiedCount: 1 };
  };
  const claims: Record<string, unknown>[] = [];
  const collections: Record<string, unknown> = {
    moves: { findOne: async () => ({ ...doc }), updateOne: async (_: unknown, change: object) => update(doc, change) },
    promotions: { findOneAndUpdate: async () => ({ claimed: 0 }), updateOne: async () => ({ modifiedCount: 1 }) },
    freeClaims: {
      insertOne: async (claim: Record<string, unknown>) => ({ insertedId: claims.push({ ...claim, _id: new ObjectId() }) }),
      updateOne: async (_: unknown, change: object) => update(claims[0], change),
      find: () => claims.filter((claim) => claim.status === "held"),
    },
  };
  const mails: { to: string; subject: string; html: string; text: string }[] = [];
  t.mock.method(mongoDb, "getCollection", (name: string) => collections[name]);
  t.mock.method(mailer, "sendMail", async (mail: (typeof mails)[number]) => Boolean(mails.push(mail)));

  const before = process.env.FREE_MOVES_LIMIT;
  process.env.FREE_MOVES_LIMIT = "100";
  t.after(() => {
    if (before === undefined) delete process.env.FREE_MOVES_LIMIT;
    else process.env.FREE_MOVES_LIMIT = before;
  });
  return { doc, mails, createdAt };
};

test("a free claim is kept like a paid move and confirmed by email", async (t) => {
  const { doc, mails } = claimSetup(t);
  await claimFreeMove({ ...doc }, true);

  assert.equal((doc.payment as { status: string }).status, "paid");
  assert.equal("personalDataExpiresAt" in doc, false);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, "merchant@example.com");
  for (const body of [mails[0].html, mails[0].text]) {
    assert.match(body, /free under our launch offer/);
    assert.match(body, /\/m\/private-token/);
    assert.doesNotMatch(body, /USD|\$\d/);
  }
});

test("a failing email does not undo a free claim", async (t) => {
  const { doc } = claimSetup(t);
  t.mock.method(mailer, "sendMail", async () => {
    throw new Error("smtp down");
  });
  await claimFreeMove({ ...doc }, true);
  assert.equal((doc.payment as { status: string }).status, "paid");
  assert.equal("personalDataExpiresAt" in doc, false);
});

test("a free spot that is never used goes back, and the preview expires again", async (t) => {
  const { doc, createdAt } = claimSetup(t);
  await claimFreeMove({ ...doc }, true);
  assert.deepEqual(await sweepFreeClaims(new Date(Date.now() + CLAIM_HOLD_MS + 1000)), { started: 0, released: 1 });
  assert.equal(doc.payment, undefined);
  assert.deepEqual(doc.personalDataExpiresAt, new Date(createdAt.getTime() + 14 * 864e5));
});
