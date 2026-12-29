import { getAdminEmail, sendMail } from "../email/mailer";

import CONFIG from "../../config";
import { Move, PAID_TIERS, StepStopCode } from "../../models/types";
import { renderEmailTemplate } from "../email/emailTemplateService";

const statusUrl = (token: string) => `${CONFIG.APP_URL}/m/${token}`;
const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** Automatic status email (brief §0): the private link, sent when the move starts. */
export const sendMoveStartedEmail = async (move: Move, token: string) => {
  const link = statusUrl(token);
  const data = { appUrl: CONFIG.APP_URL, storeHost: host(move.sourceUrl), statusUrl: link };
  return sendMail({
    to: move.email,
    subject: `Your Hopover preview for ${data.storeHost} has started`,
    html: renderEmailTemplate("moveStarted", data),
    text: `We're rebuilding ${data.storeHost} on Shopify. Follow your preview here (keep this link private):\n\n${link}\n\nIt usually takes about 15 minutes.\n\nThe Hopover team (by Swissli)`,
  });
};

export const sendPreviewReadyEmail = async (move: Move, token: string) => {
  const link = statusUrl(token);
  const data = { appUrl: CONFIG.APP_URL, storeHost: host(move.sourceUrl), statusUrl: link };
  return sendMail({
    to: move.email,
    subject: `Your Shopify preview of ${data.storeHost} is ready`,
    html: renderEmailTemplate("previewReady", data),
    text: `Your preview is ready. Open it here:\n\n${link}\n\nThe Hopover team (by Swissli)`,
  });
};

const money = (cents: number, currency: string) => `${(cents / 100).toFixed(0)} ${currency.toUpperCase()}`;

export const sendPaymentReceivedEmail = async (move: Move, token: string) => {
  const link = statusUrl(token);
  const tier = move.payment?.tier;
  const planName = tier === "switch" || tier === "standard" ? tier[0].toUpperCase() + tier.slice(1) : PAID_TIERS[tier ?? "starter"].stripeProduct;
  const amount = move.payment ? money(move.payment.amountTotal, move.payment.currency) : "";
  const data = { appUrl: CONFIG.APP_URL, storeHost: host(move.sourceUrl), statusUrl: link, planName, amount };
  return sendMail({
    to: move.email,
    subject: `Payment received: next, connect your Shopify store`,
    html: renderEmailTemplate("paymentReceived", data),
    text: `Thanks, your ${planName} move for ${data.storeHost} is paid.\n\nNext: connect your Shopify store on your private page:\n\n${link}\n\nThe Hopover team (by Swissli)`,
  });
};

/** The launch offer's version of payment received: no amount, nothing was charged. */
export const sendFreeMoveClaimedEmail = async (move: Move, token: string) => {
  const link = statusUrl(token);
  const data = { appUrl: CONFIG.APP_URL, storeHost: host(move.sourceUrl), statusUrl: link };
  return sendMail({
    to: move.email,
    subject: `Your free move is confirmed: next, connect your Shopify store`,
    html: renderEmailTemplate("freeMoveClaimed", data),
    text: `Your move for ${data.storeHost} is free under our launch offer. There is nothing to pay.\n\nWe hold your free spot for 7 days. Connect your Shopify store and press Start on your private page before then:\n\n${link}\n\nThe Hopover team (by Swissli)`,
  });
};

export const sendFullMoveStartedEmail = async (move: Move, token: string) => {
  const link = statusUrl(token);
  const shop = move.target?.shop ?? "your Shopify store";
  const data = { appUrl: CONFIG.APP_URL, storeHost: host(move.sourceUrl), statusUrl: link, shop };
  return sendMail({
    to: move.email,
    subject: `We're moving ${data.storeHost} into ${shop}`,
    html: renderEmailTemplate("fullMoveStarted", data),
    text: `Your full move has started. Follow it here:\n\n${link}\n\nThe Hopover team (by Swissli)`,
  });
};

export const sendStoreMovedEmail = async (move: Move, token: string) => {
  const link = statusUrl(token);
  const r = move.summary?.fullReport;
  const data = {
    appUrl: CONFIG.APP_URL,
    storeHost: host(move.sourceUrl),
    statusUrl: link,
    shop: move.target?.shop ?? "your Shopify store",
    productsMoved: String(r?.products.moved ?? 0),
    pages: String(r?.pages ?? 0),
    articles: String(r?.articles ?? 0),
    redirects: String((r?.redirects.created ?? 0) + (r?.redirects.existing ?? 0)),
  };
  return sendMail({
    to: move.email,
    subject: `${data.storeHost} is on Shopify`,
    html: renderEmailTemplate("storeMoved", data),
    text: `Your store is moved into ${data.shop}. Your handover checklist:\n\n${link}\n\nThe Hopover team (by Swissli)`,
  });
};

/** Admin notice. Never sent to the merchant automatically (brief §4 Concierge). */
export const sendMoveFailedAdminEmail = async (move: Move, step: string, error: string, code?: StepStopCode) => {
  const to = getAdminEmail();
  if (!to) return false;
  const site = host(move.sourceUrl);
  const { title, headline, advice } =
    code === "store_disconnected"
      ? {
          title: "Store needs reconnecting",
          headline: `${site} stopped at ${step}: its Shopify store is disconnected.`,
          advice: "The merchant was not told. Ask them to open their private move page and press Reconnect store. The move then continues by itself.",
        }
      : {
          title: "Move stopped",
          headline: `${site} stopped at ${step}.`,
          advice: "The merchant was not told. Fix the cause, then press Retry step in the dashboard, or reply to the merchant.",
        };
  const text = `${headline}\n\n${advice}\n\nReason: ${error}\n\nMove: ${move._id} (${move.sourceUrl})\nMerchant: ${move.email}`;
  return sendMail({
    to,
    subject: `[Hopover] ${title}: ${site}`,
    html: renderEmailTemplate("moveFailedAdmin", {
      appUrl: CONFIG.APP_URL,
      moveId: String(move._id),
      title,
      headline,
      advice,
      sourceUrl: move.sourceUrl,
      merchantEmail: move.email,
      error,
    }),
    text,
  });
};
