import END_POINTS from "../models/endpoints";
import MovesController from "../controllers/MovesController";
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
movesRouter.get(END_POINTS.ADMIN.MOVES, adminAuthMiddleware, MovesController.listMovesHandler);

export default movesRouter;
