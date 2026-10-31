import { RequestHandler } from "express";
import { timingSafeEqual } from "crypto";

import CONFIG from "../config";

/**
 * Guards internal admin endpoints (Saeed and Yasser only).
 * Send `Authorization: Bearer <ADMIN_API_KEY>`.
 */
export const adminAuthMiddleware: RequestHandler = (request, response, next) => {
  const expected = CONFIG.ADMIN_API_KEY;
  const provided = request.headers.authorization?.replace(/^Bearer\s+/i, "") ?? "";

  const isValid =
    Boolean(expected) &&
    provided.length === expected!.length &&
    timingSafeEqual(Buffer.from(provided), Buffer.from(expected!));

  if (!isValid) {
    response.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
};
