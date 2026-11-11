import { RequestHandler } from "express";
import { timingSafeEqual } from "crypto";

import CONFIG from "../config";
import { adminMiddleware } from "./adminMiddleware";
import { authMiddleware } from "./authMiddleware";

/**
 * True when the Authorization header carries the shared ADMIN_API_KEY.
 * Length is checked first: timingSafeEqual throws when the buffers differ in size.
 */
export const bearerMatchesKey = (authorization: string | undefined, expected: string | undefined): boolean => {
  if (!expected) return false;
  const provided = authorization?.replace(/^Bearer\s+/i, "") ?? "";
  if (!provided || provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
};

/**
 * Admin routes accept either the existing API key (scripts, curl) or a signed-in
 * user whose role is admin.
 */
export const requireAdmin: RequestHandler = (request, response, next) => {
  if (bearerMatchesKey(request.headers.authorization, CONFIG.ADMIN_API_KEY)) {
    next();
    return;
  }
  authMiddleware(request, response, (error?: unknown) => {
    if (error) {
      next(error);
      return;
    }
    adminMiddleware(request, response, next);
  });
};
