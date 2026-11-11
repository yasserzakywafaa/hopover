import END_POINTS from "../models/endpoints";
import MovesController from "../controllers/MovesController";
import * as PaidMove from "../controllers/PaidMoveController";
import { Router } from "express";
import { adminAuthMiddleware } from "../middleware/adminAuthMiddleware";
import rateLimit from "express-rate-limit";

const movesRouter = Router();

/** Starting a preview costs crawl time and model budget: 5 per IP per hour. */
const createMoveLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too_many_moves" },
});

movesRouter.post(END_POINTS.MOVES.CREATE, createMoveLimiter, MovesController.createMoveHandler);
movesRouter.get(END_POINTS.MOVES.STATUS, MovesController.getMoveStatusHandler);
movesRouter.get(END_POINTS.MOVES.SCREEN, MovesController.getMoveScreenHandler);
movesRouter.post(END_POINTS.MOVES.REBUILD_PREVIEW, createMoveLimiter, MovesController.rebuildPreviewHandler);
movesRouter.get(END_POINTS.ADMIN.MOVES, adminAuthMiddleware, MovesController.listMovesHandler);
movesRouter.get(END_POINTS.ADMIN.PREVIEW_STORES, adminAuthMiddleware, MovesController.previewStoresHandler);

// Paid full move (PAID_MOVE.md)
const paidLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, message: { error: "too_many_requests" } });
movesRouter.post(END_POINTS.MOVES.CHECKOUT, paidLimiter, PaidMove.checkoutHandler);
movesRouter.post(END_POINTS.MOVES.SOURCE, paidLimiter, PaidMove.sourceHandler);
movesRouter.post(END_POINTS.MOVES.SOURCE_CSV, paidLimiter, ...PaidMove.sourceCsvHandler);
movesRouter.post(END_POINTS.MOVES.THEME_ACCESS, paidLimiter, PaidMove.themeAccessHandler);
movesRouter.post(END_POINTS.MOVES.FULL, paidLimiter, PaidMove.startFullHandler);
movesRouter.post(END_POINTS.MOVES.CLAIM_FREE, paidLimiter, PaidMove.claimFreeHandler);
movesRouter.get(END_POINTS.PROMO.LAUNCH, PaidMove.launchOfferHandler);
movesRouter.get(END_POINTS.SHOPIFY.INSTALL, paidLimiter, PaidMove.shopifyInstallHandler);
movesRouter.get(END_POINTS.SHOPIFY.CALLBACK, PaidMove.shopifyCallbackHandler);
movesRouter.post(END_POINTS.ADMIN.MARK_PAID, adminAuthMiddleware, PaidMove.adminMarkPaidHandler);
movesRouter.post(END_POINTS.ADMIN.CONNECT_DEV_STORE, adminAuthMiddleware, PaidMove.adminConnectDevStoreHandler);

export default movesRouter;
