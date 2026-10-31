import { getAdminEmail, sendMail } from "../email/mailer";

import CONFIG from "../../config";
import { Move } from "../../models/types";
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

/** Admin notice. Never sent to the merchant automatically (brief §4 Concierge). */
export const sendMoveFailedAdminEmail = async (move: Move, step: string, error: string) => {
  const to = getAdminEmail();
  if (!to) return false;
  const text = `Move ${move._id} (${move.sourceUrl}) failed at step "${step}".\n\nError: ${error}\n\nMerchant: ${move.email}`;
  return sendMail({
    to,
    subject: `[Hopover] Move failed at ${step}: ${host(move.sourceUrl)}`,
    html: renderEmailTemplate("moveFailedAdmin", {
      appUrl: CONFIG.APP_URL,
      moveId: String(move._id),
      step,
      storeHost: host(move.sourceUrl),
      sourceUrl: move.sourceUrl,
      merchantEmail: move.email,
      error,
    }),
    text,
  });
};
