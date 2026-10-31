import { NextFunction, Request, Response } from "express";
import {
  countRecentMovesByEmail,
  createMove,
  getMoveByToken,
  listMoves,
  toPublicMove,
} from "../services/moves/moveService";

import { RobotsDisallowedError } from "../services/pipeline/http/politeFetch";
import { detectSquarespace } from "../services/pipeline/sources/squarespace/detect";
import { enqueueMoveStep } from "../services/pipeline/orchestrator";
import { isWellFormedToken } from "../services/moves/moveToken";
import { sendMoveStartedEmail } from "../services/moves/moveEmails";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_MOVES_PER_EMAIL_PER_DAY = 5;

const normaliseUrl = (value: unknown): string | null => {
  if (typeof value !== "string" || value.length > 300) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) return null;
    // Only public hostnames: no IPs, no localhost (basic SSRF guard).
    if (/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[.*\])$/i.test(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
};

/** POST /api/v1/moves: start a free preview. */
export const createMoveHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const sourceUrl = normaliseUrl(request.body?.sourceUrl);
    const email = typeof request.body?.email === "string" ? request.body.email.trim() : "";
    const ownsSite = request.body?.ownsSite === true;

    if (!sourceUrl) return void response.status(400).json({ error: "invalid_url" });
    if (!EMAIL_PATTERN.test(email) || email.length > 254)
      return void response.status(400).json({ error: "invalid_email" });
    if (!ownsSite) return void response.status(400).json({ error: "ownership_not_confirmed" });

    if ((await countRecentMovesByEmail(email, 864e5)) >= MAX_MOVES_PER_EMAIL_PER_DAY) {
      return void response.status(429).json({ error: "too_many_moves" });
    }

    let detection;
    try {
      detection = await detectSquarespace(sourceUrl);
    } catch (error) {
      if (error instanceof RobotsDisallowedError)
        return void response.status(422).json({ error: "robots_disallowed" });
      return void response.status(422).json({ error: "site_unreachable" });
    }
    if (!detection.isSquarespace) return void response.status(422).json({ error: "not_squarespace" });

    const { move, token } = await createMove({
      email,
      sourceUrl: new URL(detection.finalUrl).origin,
      ownsSite,
      squarespaceVersion: detection.version,
      requestIp: request.ip,
    });

    await enqueueMoveStep(move._id, "reader");
    sendMoveStartedEmail(move, token).catch(() => undefined);

    response.status(201).json({ token });
  } catch (error) {
    next(error);
  }
};

/** GET /api/v1/moves/:token: public status (no PII). */
export const getMoveStatusHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const token = String(request.params.token ?? "");
    if (!isWellFormedToken(token)) return void response.status(404).json({ error: "not_found" });
    const move = await getMoveByToken(token);
    if (!move) return void response.status(404).json({ error: "not_found" });
    response.set("Cache-Control", "no-store").json(toPublicMove(move));
  } catch (error) {
    next(error);
  }
};

/** GET /api/v1/admin/moves: for Saeed and Yasser (ADMIN_API_KEY). */
export const listMovesHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const limit = Math.min(Number(request.query.limit) || 50, 200);
    response.json({ results: await listMoves(limit) });
  } catch (error) {
    next(error);
  }
};

const MovesController = { createMoveHandler, getMoveStatusHandler, listMovesHandler };

export default MovesController;
