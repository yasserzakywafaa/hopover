import END_POINTS from "../models/endpoints";
import { Router } from "express";
import { requireAdmin } from "../middleware/requireAdmin";
import * as Admin from "../controllers/AdminController";

const adminRouter = Router();

adminRouter.get(END_POINTS.ADMIN.MOVES, requireAdmin, Admin.listMovesHandler);
adminRouter.get(END_POINTS.ADMIN.MOVE, requireAdmin, Admin.getMoveHandler);
adminRouter.get(END_POINTS.ADMIN.MOVE_SCREEN, requireAdmin, Admin.moveScreenHandler);
adminRouter.post(END_POINTS.ADMIN.RETRY_STEP, requireAdmin, Admin.retryStepHandler);
adminRouter.post(END_POINTS.ADMIN.REBUILD_PREVIEW, requireAdmin, Admin.rebuildPreviewHandler);
adminRouter.post(END_POINTS.ADMIN.MARK_PAID, requireAdmin, Admin.adminMarkPaidHandler);
adminRouter.post(END_POINTS.ADMIN.CONNECT_DEV_STORE, requireAdmin, Admin.adminConnectDevStoreHandler);
adminRouter.get(END_POINTS.ADMIN.CUSTOMERS, requireAdmin, Admin.listCustomersHandler);
adminRouter.get(END_POINTS.ADMIN.CUSTOMER, requireAdmin, Admin.getCustomerHandler);
adminRouter.get(END_POINTS.ADMIN.PREVIEW_STORES, requireAdmin, Admin.previewStoresHandler);
adminRouter.get(END_POINTS.ADMIN.JOBS, requireAdmin, Admin.listJobsHandler);
adminRouter.get(END_POINTS.ADMIN.USERS, requireAdmin, Admin.listUsersHandler);
adminRouter.put(END_POINTS.ADMIN.USER_ROLE, requireAdmin, Admin.setRoleHandler);
adminRouter.post(END_POINTS.ADMIN.USER_BLOCK, requireAdmin, Admin.blockUserHandler);
adminRouter.post(END_POINTS.ADMIN.USER_UNBLOCK, requireAdmin, Admin.unblockUserHandler);
adminRouter.delete(END_POINTS.ADMIN.USER_DELETE, requireAdmin, Admin.deleteUserHandler);

export default adminRouter;
