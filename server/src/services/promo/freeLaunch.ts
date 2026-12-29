import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";
import { Move, PAID_TIERS } from "../../models/types";
import { getMoveById, keepMoveData, moveToken, offerFor, previewExpiresAt, updateMove } from "../moves/moveService";

import { ObjectId } from "mongodb";
import { sendFreeMoveClaimedEmail } from "../moves/moveEmails";

/**
 * Launch offer (FREE_LAUNCH.md): the first N full moves of stores on the Starter
 * plan (up to 1,000 products) are free. Bigger stores get the Starter price off
 * their plan while free spots remain.
 *
 * The count lives in Mongo, never in analytics: one counter document, bumped with
 * a conditional $inc, so two people can never take the last spot. A claim holds its
 * spot for 7 days; if the full move has not started by then, the spot goes back.
 */
export const PROMO_ID = "launch";
export const FREE_MOVE_TIER = "starter" as const;
export const FREE_MAX_PRODUCTS = PAID_TIERS[FREE_MOVE_TIER].maxProducts;
/** What bigger stores save while the offer runs: the Starter price. */
export const LAUNCH_DISCOUNT_USD = PAID_TIERS[FREE_MOVE_TIER].priceUsd;
export const CLAIM_HOLD_MS = 7 * 24 * 60 * 60 * 1000;

/** FREE_MOVES_LIMIT (e.g. 100) turns the offer on; unset, 0 or junk keeps it off. */
export const freeMovesLimit = (): number => {
  const raw = Number(process.env.FREE_MOVES_LIMIT ?? 0);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
};

interface PromoCounter {
  _id: string;
  claimed: number;
  updatedAt: Date;
}

export interface FreeClaim {
  _id?: ObjectId;
  promo: string;
  moveId: ObjectId;
  /** The store's host without "www.": one free move per store. */
  sourceHost: string;
  /** One free move per email. */
  email: string;
  status: "held" | "started" | "released";
  testimonialOk: boolean;
  claimedAt: Date;
  holdUntil: Date;
  startedAt?: Date;
  releasedAt?: Date;
}

const counters = () => getCollection<PromoCounter>(DBCollectionsEnum.promotions);
const claims = () => getCollection<FreeClaim>(DBCollectionsEnum.freeClaims);

export class FreeLaunchError extends Error {
  constructor(
    public readonly code: "offer_closed" | "sold_out" | "not_ready" | "already_paid" | "too_big" | "already_claimed" | "testimonial_required",
    public readonly status = 409,
  ) {
    super(code);
  }
}

export const sourceHostOf = (sourceUrl: string): string => {
  try {
    return new URL(sourceUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return sourceUrl.toLowerCase();
  }
};

/** Why this move can't take a free spot (ignoring the count), or null when it can. */
export const freeMoveBlocker = (move: Move): FreeLaunchError["code"] | null => {
  if (move.payment?.status === "paid") return "already_paid";
  if (move.status !== "preview_ready") return "not_ready";
  const offer = offerFor(move);
  if (!offer) return "not_ready";
  if ("quote" in offer || offer.tier !== FREE_MOVE_TIER) return "too_big";
  return null;
};

export const ensurePromoIndexes = async (): Promise<void> => {
  await counters().updateOne({ _id: PROMO_ID }, { $setOnInsert: { claimed: 0, updatedAt: new Date() } }, { upsert: true });
  const active = { status: { $in: ["held", "started"] } };
  await claims().createIndex({ promo: 1, sourceHost: 1 }, { unique: true, partialFilterExpression: active, name: "one_per_store" });
  await claims().createIndex({ promo: 1, email: 1 }, { unique: true, partialFilterExpression: active, name: "one_per_email" });
  await claims().createIndex({ moveId: 1 });
  await claims().createIndex({ status: 1, holdUntil: 1 });
};

export interface LaunchOfferStatus {
  active: boolean;
  limit: number;
  claimed: number;
  remaining: number;
  freeMaxProducts: number;
  discountUsd: number;
}

export const toOfferStatus = (limit: number, claimed: number): LaunchOfferStatus => {
  const remaining = Math.max(0, limit - claimed);
  return { active: remaining > 0, limit, claimed: Math.min(claimed, limit), remaining, freeMaxProducts: FREE_MAX_PRODUCTS, discountUsd: LAUNCH_DISCOUNT_USD };
};

export const getOfferStatus = async (): Promise<LaunchOfferStatus> => {
  const limit = freeMovesLimit();
  const counter = await counters().findOne({ _id: PROMO_ID });
  return toOfferStatus(limit, counter?.claimed ?? 0);
};

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

/** Takes a free spot for this move and marks it paid ($0). Throws FreeLaunchError. */
export const claimFreeMove = async (move: Move & { _id: ObjectId }, testimonialOk: boolean): Promise<FreeClaim> => {
  const limit = freeMovesLimit();
  if (!limit) throw new FreeLaunchError("offer_closed");
  if (!testimonialOk) throw new FreeLaunchError("testimonial_required", 400);
  const blocker = freeMoveBlocker(move);
  if (blocker) throw new FreeLaunchError(blocker);

  // The spot first: the conditional $inc is what keeps the count at or under the limit.
  const taken = await counters().findOneAndUpdate(
    { _id: PROMO_ID, claimed: { $lt: limit } },
    { $inc: { claimed: 1 }, $set: { updatedAt: new Date() } },
  );
  if (!taken) throw new FreeLaunchError("sold_out");

  const now = new Date();
  const claim: FreeClaim = {
    promo: PROMO_ID,
    moveId: move._id,
    sourceHost: sourceHostOf(move.sourceUrl),
    email: move.email.toLowerCase(),
    status: "held",
    testimonialOk,
    claimedAt: now,
    holdUntil: new Date(now.getTime() + CLAIM_HOLD_MS),
  };
  try {
    const { insertedId } = await claims().insertOne(claim);
    claim._id = insertedId;
  } catch (error) {
    await giveBackSpot();
    if (isDuplicateKey(error)) throw new FreeLaunchError("already_claimed");
    throw error;
  }

  // Paid at $0 through the same path as an admin mark-paid (fullMove.markPaid semantics).
  const latest = await getMoveById(move._id);
  if (!latest || latest.payment?.status === "paid") {
    await releaseClaim(claim, "paid meanwhile");
    throw new FreeLaunchError("already_paid");
  }
  await updateMove(move._id, {
    payment: { status: "paid", tier: FREE_MOVE_TIER, amountTotal: 0, currency: "usd", via: "free_launch", paidAt: now },
  });
  await keepMoveData(move._id);
  const token = moveToken(latest);
  if (token) await sendFreeMoveClaimedEmail(latest, token).catch(() => undefined);
  console.log(`🎁 Free launch move claimed for ${claim.sourceHost} (${taken.claimed + 1}/${limit})`);
  return claim;
};

const giveBackSpot = () =>
  counters().updateOne({ _id: PROMO_ID, claimed: { $gt: 0 } }, { $inc: { claimed: -1 }, $set: { updatedAt: new Date() } });

const releaseClaim = async (claim: FreeClaim, why: string) => {
  const res = await claims().updateOne({ _id: claim._id, status: "held" }, { $set: { status: "released", releasedAt: new Date() } });
  if (res.modifiedCount) {
    await giveBackSpot();
    console.log(`🎁 Free spot released for ${claim.sourceHost}: ${why}`);
  }
};

/** Deletes a move's claims (store host, email). A spot whose full move never started goes back to the offer. */
export const forgetFreeClaims = async (move: Move & { _id: ObjectId }): Promise<void> => {
  if (!move.fullStartedAt) {
    for await (const claim of claims().find({ moveId: move._id, status: "held" })) await releaseClaim(claim, "store data deleted");
  }
  await claims().deleteMany({ moveId: move._id });
};

/** The free claim of a move, if it holds one (for the status page). */
export const activeClaimFor = (moveId: ObjectId) => claims().findOne({ moveId, status: { $in: ["held", "started"] } });

/**
 * Hourly: a held spot whose full move started is kept for good; one that passed
 * its 7 days without starting goes back, and the move is an unpaid preview again
 * (with a preview's expiry, so it is not kept forever).
 */
export const sweepFreeClaims = async (now = new Date()): Promise<{ started: number; released: number }> => {
  let started = 0;
  let released = 0;
  for await (const claim of claims().find({ promo: PROMO_ID, status: "held" })) {
    const move = await getMoveById(claim.moveId);
    if (move?.fullStartedAt) {
      await claims().updateOne({ _id: claim._id, status: "held" }, { $set: { status: "started", startedAt: move.fullStartedAt } });
      started++;
      continue;
    }
    if (move && claim.holdUntil > now) continue;
    if (move?.payment?.via === "free_launch" && move.payment.status === "paid") {
      await getCollection<Move>(DBCollectionsEnum.moves).updateOne({ _id: move._id }, { $unset: { payment: "" }, $set: { updatedAt: now, personalDataExpiresAt: previewExpiresAt(move.createdAt) } });
    }
    await releaseClaim(claim, move ? "not started within 7 days" : "move removed");
    released++;
  }
  return { started, released };
};
