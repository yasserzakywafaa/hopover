/**
 * Integration check for the launch offer against a real MongoDB:
 *   MONGODB_URI=mongodb://127.0.0.1:27017 FREE_MOVES_LIMIT=3 npx ts-node scripts/free-launch-db-check.ts
 * Uses (and empties) the hopover_dev database's promotions/freeClaims/moves collections — never run it on production.
 */
import assert from "node:assert/strict";

import { DBCollectionsEnum, closeDatabase, databaseInit, getCollection } from "../src/models/mongoDb";
import { claimFreeMove, getOfferStatus, sweepFreeClaims, FreeLaunchError, CLAIM_HOLD_MS } from "../src/services/promo/freeLaunch";
import { Move } from "../src/models/types";
import { ObjectId } from "mongodb";
import { getMoveById } from "../src/services/moves/moveService";

const fakeMove = (i: number, products = 30): Move & { _id: ObjectId } =>
  ({
    _id: new ObjectId(),
    tokenHash: `hash-${i}-${Math.random()}`,
    email: `merchant${i}@example.com`,
    sourceUrl: `https://www.store${i}.example`,
    ownsSite: true,
    tier: "preview",
    status: "preview_ready",
    steps: {},
    summary: { found: { products, variants: 0, images: 0, pages: 0, collections: 0, reviews: 0, urls: 0 } },
    metrics: { minutesPerStep: {}, humanMinutes: 0, modelCostUsd: 0 },
    createdAt: new Date(),
    updatedAt: new Date(),
    personalDataExpiresAt: new Date(Date.now() + 14 * 864e5),
  }) as never;

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (error) {
    if (error instanceof FreeLaunchError) return error.code;
    throw error;
  }
};

const main = async () => {
  if (process.env.NODE_ENV === "production") throw new Error("not on production");
  await databaseInit();
  const moves = getCollection<Move>(DBCollectionsEnum.moves);
  await Promise.all([moves.deleteMany({}), getCollection(DBCollectionsEnum.freeClaims).deleteMany({})]);
  await getCollection<{ _id: string; claimed: number }>(DBCollectionsEnum.promotions).updateOne({ _id: "launch" }, { $set: { claimed: 0 } });

  // 10 stores race for 3 spots: exactly 3 win.
  const batch = Array.from({ length: 10 }, (_, i) => fakeMove(i));
  await moves.insertMany(batch);
  const results = await Promise.all(batch.map((m) => code(claimFreeMove(m, true))));
  assert.equal(results.filter((r) => r === "ok").length, 3, results.join(","));
  assert.equal(results.filter((r) => r === "sold_out").length, 7);
  assert.deepEqual(await getOfferStatus().then((s) => [s.claimed, s.remaining, s.active]), [3, 0, false]);
  const winner = batch[results.indexOf("ok")];
  const paid = await getMoveById(winner._id);
  assert.equal(paid?.payment?.via, "free_launch");
  assert.equal(paid?.payment?.amountTotal, 0);
  assert.equal(paid?.personalDataExpiresAt, undefined);
  console.log("✓ race: 3 of 10 won, 7 sold out");

  // Expired hold without a start: spot back, move unpaid.
  await getCollection(DBCollectionsEnum.freeClaims).updateOne({ moveId: winner._id }, { $set: { holdUntil: new Date(Date.now() - 1000) } });
  // Another winner started its full move: kept for good.
  const starter = batch[results.lastIndexOf("ok")];
  await moves.updateOne({ _id: starter._id }, { $set: { fullStartedAt: new Date() } });
  assert.deepEqual(await sweepFreeClaims(), { started: 1, released: 1 });
  const released = await getMoveById(winner._id);
  assert.equal(released?.payment, undefined);
  assert.equal(released?.personalDataExpiresAt?.getTime(), winner.createdAt.getTime() + 14 * 864e5);
  assert.equal((await getMoveById(starter._id))?.personalDataExpiresAt, undefined);
  assert.equal((await getOfferStatus()).remaining, 1);
  console.log("✓ sweep: started kept, expired released");

  // Same store again (www or not) and same email: refused, spot not used.
  const sameStore = { ...fakeMove(99), sourceUrl: starter.sourceUrl.replace("www.", "") };
  const sameEmail = { ...fakeMove(98), email: starter.email.toUpperCase() };
  await moves.insertMany([sameStore, sameEmail]);
  assert.equal(await code(claimFreeMove(sameStore, true)), "already_claimed");
  assert.equal(await code(claimFreeMove({ ...sameEmail, email: sameEmail.email }, true)), "already_claimed");
  assert.equal((await getOfferStatus()).remaining, 1);
  console.log("✓ one per store and per email");

  // Too big, no testimonial OK, then the released spot goes to a new store.
  const big = fakeMove(50, 1500);
  const fresh = fakeMove(51);
  await moves.insertMany([big, fresh]);
  assert.equal(await code(claimFreeMove(big, true)), "too_big");
  assert.equal(await code(claimFreeMove(fresh, false)), "testimonial_required");
  assert.equal(await code(claimFreeMove(fresh, true)), "ok");
  assert.equal((await getOfferStatus()).remaining, 0);
  assert.ok(CLAIM_HOLD_MS === 7 * 24 * 3600 * 1000);
  console.log("✓ too big / testimonial / reused spot");

  await closeDatabase();
};

main().catch(async (error) => {
  console.error(error);
  await closeDatabase();
  process.exit(1);
});
