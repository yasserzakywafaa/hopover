import { NextFunction, Request, Response } from "express";
import {
  countRecentMovesByEmail,
  createMove,
  getMoveByToken,
  rebuildPreview,
  listMoves,
  toPublicMove,
} from "../services/moves/moveService";

import { RobotsDisallowedError } from "../services/pipeline/http/politeFetch";
import { detectSquarespace } from "../services/pipeline/sources/squarespace/detect";
import { enqueueMoveStep } from "../services/pipeline/orchestrator";
import { REQUIRED_SCOPES } from "../services/pipeline/mover/mover";
import { getAccessToken } from "../services/shopify/shopifyClient";
import { poolReport } from "../services/shopify/previewPool";
import { themeAccessPassword } from "../services/shopify/themeCli";
import { getObject } from "../services/storage/objectStore";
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

/**
 * GET /api/v1/moves/:token/screens/:role/:device[?version=after]: the Designer's
 * screenshot of the merchant's own public site, or the Checker's of the Shopify preview. Same secret token as the status page.
 */
export const getMoveScreenHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const token = String(request.params.token ?? "");
    const role = String(request.params.role ?? "");
    const device = String(request.params.device ?? "");
    if (!isWellFormedToken(token) || !["desktop", "mobile"].includes(device)) {
      return void response.status(404).end();
    }
    const after = request.query.version === "after";
    const move = await getMoveByToken(token);
    const roles = after ? move?.summary?.compare?.roles : move?.summary?.design?.screens;
    if (!move?._id || !roles?.includes(role)) return void response.status(404).end();
    const image = await getObject(`moves/${move._id.toHexString()}/screens/${role}-${device}${after ? "-after" : ""}.jpg`);
    response
      .set({
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=3600",
        // The web app (another origin) shows it in <img>; helmet's default would block that.
        "Cross-Origin-Resource-Policy": "cross-origin",
      })
      .send(image);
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

/** POST /api/v1/moves/:token/preview/rebuild: the preview store went to another move; build the preview again. */
export const rebuildPreviewHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const token = String(request.params.token ?? "");
    if (!isWellFormedToken(token)) return void response.status(404).json({ error: "not_found" });
    const move = await getMoveByToken(token);
    if (!move?._id) return void response.status(404).json({ error: "not_found" });
    if (!(await rebuildPreview(move._id))) return void response.status(409).json({ error: "nothing_to_rebuild" });
    await enqueueMoveStep(move._id, "mover");
    response.status(202).json({ ok: true });
  } catch (error) {
    next(error);
  }
};

/** GET /api/v1/admin/preview-stores: is each pool store ready (app + scopes + Theme Access), and who holds it. */
export const previewStoresHandler = async (_request: Request, response: Response, next: NextFunction) => {
  try {
    const stores = await poolReport(async (shop) => {
      const { scopes } = await getAccessToken(shop);
      const missing = REQUIRED_SCOPES.filter((s) => !scopes.includes(s) && !(s.startsWith("read_") && scopes.includes(s.replace("read_", "write_"))));
      return { ok: true, missing };
    }, (shop) => Boolean(themeAccessPassword(shop)));
    response.set("Cache-Control", "no-store").json({ ready: stores.filter((s) => s.ready).length, total: stores.length, stores });
  } catch (error) {
    next(error);
  }
};

const MovesController = { createMoveHandler, getMoveStatusHandler, getMoveScreenHandler, listMovesHandler, rebuildPreviewHandler, previewStoresHandler };

export default MovesController;
