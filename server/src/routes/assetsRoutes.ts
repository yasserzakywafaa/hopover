import { NextFunction, Request, Response, Router } from "express";

import { ObjectId } from "mongodb";
import { getDawnZip } from "../services/shopify/dawnZip";
import { getObject } from "../services/storage/objectStore";

/**
 * Files Shopify downloads while the Mover builds a store (themeCreate,
 * fileCreate need public URLs). Nothing private: the Dawn theme (MIT) and a
 * logo already public on the merchant's site.
 */
const assetsRouter = Router();

const crossOrigin = { "Cross-Origin-Resource-Policy": "cross-origin" };

assetsRouter.get("/api/v1/assets/dawn.zip", async (_request: Request, response: Response, next: NextFunction) => {
  try {
    const zip = await getDawnZip();
    response.set({ "Content-Type": "application/zip", "Cache-Control": "public, max-age=3600", ...crossOrigin }).send(zip);
  } catch (error) {
    next(error);
  }
});

assetsRouter.get("/api/v1/assets/moves/:moveId/logo.png", async (request: Request, response: Response, next: NextFunction) => {
  try {
    const moveId = String(request.params.moveId ?? "");
    if (!ObjectId.isValid(moveId)) return void response.status(404).end();
    const image = await getObject(`moves/${new ObjectId(moveId).toHexString()}/logo.png`).catch(() => undefined);
    if (!image) return void response.status(404).end();
    response.set({ "Content-Type": "image/png", "Cache-Control": "public, max-age=86400", ...crossOrigin }).send(image);
  } catch (error) {
    next(error);
  }
});

export default assetsRouter;
