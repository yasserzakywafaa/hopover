import { ArchivedMove, Move } from "../../models/types";
import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";
import { createHmac, timingSafeEqual } from "crypto";
import { billingRecordExpiresAt } from "../moves/moveService";
import { createMoveToken, hashMoveToken } from "../moves/moveToken";
import { reclaimPreviewStores, wipeReclaimedStores } from "./previewPool";

import { ObjectId } from "mongodb";
import { cancelMoveJobs } from "../pipeline/orchestrator";
import { deleteFolder } from "../storage/objectStore";
import { deleteMerchantToken } from "./merchantTokens";
import { forgetFreeClaims } from "../promo/freeLaunch";
import { getAgenda } from "../agenda/agendaService";
import { normaliseShop } from "./oauth";
import { wipePreviewStore } from "../pipeline/mover/wipe";

/**
 * Shopify's mandatory privacy webhooks. We never read shoppers, customers or
 * orders from Shopify (no such scope), so the two customer topics have nothing
 * to hand over or delete; shop/redact deletes what we hold for a store.
 * https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance
 */
export const PRIVACY_TOPICS = ["customers/data_request", "customers/redact", "shop/redact"] as const;
export type PrivacyTopic = (typeof PRIVACY_TOPICS)[number];

export const REDACT_JOB = "shopify-redact";

/** Shopify sends shop/redact this long after the app was uninstalled. */
const REDACT_DELAY_MS = 48 * 3_600_000;

/** Webhooks are signed over the raw body, in base64 (the install callback signs its query, in hex). */
export const verifyWebhookHmac = (rawBody: unknown, header: string | undefined, secret = process.env.SHOPIFY_CLIENT_SECRET ?? ""): boolean => {
  if (!Buffer.isBuffer(rawBody) || !header || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(header, "base64");
  return received.length === expected.length && timingSafeEqual(received, expected);
};

/** Quick on purpose (Shopify waits 5 s): the deletion itself runs as a job. False for a body without a store. */
export const handlePrivacyWebhook = async (topic: PrivacyTopic, payload: { shop_domain?: unknown; data_request?: { id?: unknown } }): Promise<boolean> => {
  const shop = normaliseShop(String(payload.shop_domain ?? ""));
  if (!shop) return false;
  // Never log the customer's id, email or phone from the payload.
  if (topic === "customers/data_request") {
    console.log(`🔒 ${topic} for ${shop} (request ${Number(payload.data_request?.id) || "?"}): we hold no customer data from Shopify`);
  } else if (topic === "customers/redact") {
    console.log(`🔒 ${topic} for ${shop}: nothing to delete, we hold no customer data from Shopify`);
  } else {
    await getAgenda().now(REDACT_JOB, { shop, requestedAt: new Date() });
    console.log(`🔒 ${topic} for ${shop}: deletion queued`);
  }
  return true;
};

const moves = () => getCollection<Move>(DBCollectionsEnum.moves);

/** What stays of a paid or free-claimed move. Field by field, so nothing new slips in. */
export const toArchivedMove = (move: Move & { _id: ObjectId }, now = new Date()): ArchivedMove | undefined => {
  const { payment, target } = move;
  if (!payment || payment.status === "pending" || !target) return undefined;
  return {
    _id: move._id,
    tokenHash: hashMoveToken(createMoveToken()),
    target: { shop: target.shop },
    tier: payment.tier,
    payment: {
      status: payment.status,
      tier: payment.tier,
      amountTotal: payment.amountTotal,
      currency: payment.currency,
      via: payment.via,
      ...(payment.sessionId ? { sessionId: payment.sessionId } : {}),
      ...(payment.paymentIntentId ? { paymentIntentId: payment.paymentIntentId } : {}),
      ...(payment.paidAt ? { paidAt: payment.paidAt } : {}),
    },
    status: move.status,
    createdAt: move.createdAt,
    updatedAt: now,
    ...(move.fullStartedAt ? { fullStartedAt: move.fullStartedAt } : {}),
    ...(move.fullFinishedAt ? { fullFinishedAt: move.fullFinishedAt } : {}),
    archivedAt: now,
    archiveReason: "shop_redact",
    // A refunded move was last changed by the refund, which is a booking of its own.
    personalDataExpiresAt: billingRecordExpiresAt(payment.status === "refunded" ? move.updatedAt : (payment.paidAt ?? move.createdAt)),
  };
};

/**
 * Deletes everything we hold for a merchant's store. Safe to run again: the move
 * itself goes last, so a run that stopped half-way finds it and finishes.
 */
export const redactShop = async (shop: string, requestedAt: Date): Promise<void> => {
  const ofShop = { "target.shop": shop, "target.via": "oauth" as const, archivedAt: { $exists: false } };
  // Connected after the uninstall this request is about: the merchant is back, and a move may be running.
  if (await moves().findOne({ ...ofShop, "target.connectedAt": { $gt: new Date(requestedAt.getTime() - REDACT_DELAY_MS) } })) {
    console.warn(`🔒 shop/redact for ${shop}: kept, the store was connected again after the uninstall`);
    return;
  }
  await deleteMerchantToken(shop);
  let archived = 0;
  const found = await moves().find(ofShop).toArray();
  for (const move of found) {
    await cancelMoveJobs(move._id);
    await deleteFolder(`moves/${move._id.toHexString()}/`);
    await forgetFreeClaims(move);
    await reclaimPreviewStores(move._id);
    const record = toArchivedMove(move);
    if (record) {
      // A billing record is not a full Move any more; the dashboard shows it by archivedAt.
      await moves().replaceOne({ _id: move._id }, record as unknown as Move);
      archived++;
    } else {
      await moves().deleteOne({ _id: move._id });
    }
  }
  await wipeReclaimedStores((store) => wipePreviewStore(store, (message, extra) => console.log(`[redact · ${store}] ${message}`, extra ?? "")));
  console.log(`🔒 shop/redact for ${shop}: done, ${archived} move(s) archived for billing, ${found.length - archived} deleted`);
};
