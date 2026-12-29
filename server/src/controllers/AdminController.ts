import { NextFunction, Request, Response } from "express";
import { User } from "../models/types/user";
import { deleteAdminUser, listAdminUsers, setUserBlocked, setUserRole } from "../services/admin/adminUsersService";
import { getCustomer, listCustomers } from "../services/admin/adminCustomersService";
import { listAdminJobs } from "../services/admin/adminJobsService";
import { getAdminMove, listAdminMoves, readAdminScreen, rebuildAdminPreview, retryMoveStep } from "../services/admin/adminMovesService";
import { previewPoolReport } from "../services/shopify/poolHealth";
import { adminConnectDevStoreHandler, adminMarkPaidHandler } from "./PaidMoveController";

const pageOf = (request: Request) => ({
  pageNumber: Math.max(1, Number(request.query.pageNumber) || 1),
  pageSize: Math.min(100, Math.max(1, Number(request.query.pageSize) || 20)),
});

const stringQuery = (value: unknown) => (typeof value === "string" ? value : undefined);

export const listMovesHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const { pageNumber, pageSize } = pageOf(request);
    response.json(
      await listAdminMoves(
        {
          status: stringQuery(request.query.status),
          phase: stringQuery(request.query.phase),
          tier: stringQuery(request.query.tier),
          paid: stringQuery(request.query.paid),
          from: stringQuery(request.query.from),
          to: stringQuery(request.query.to),
          search: stringQuery(request.query.search),
          archived: stringQuery(request.query.archived),
        },
        pageNumber,
        pageSize,
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const getMoveHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await getAdminMove(String(request.params.id ?? ""));
    if (!found) return void response.status(404).json({ error: "not_found" });
    response.json(found);
  } catch (error) {
    next(error);
  }
};

export const moveScreenHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const image = await readAdminScreen(
      String(request.params.id ?? ""),
      String(request.params.role ?? ""),
      String(request.params.device ?? ""),
      request.query.version === "after",
    );
    if (!image) return void response.status(404).end();
    response.set({ "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "Cross-Origin-Resource-Policy": "cross-origin" }).send(image);
  } catch (error) {
    next(error);
  }
};

export const retryStepHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const result = await retryMoveStep(String(request.params.id ?? ""), String(request.params.step ?? ""));
    if ("error" in result) {
      const status = result.error === "not_found" ? 404 : result.error === "not_retryable" ? 409 : 400;
      return void response.status(status).json(result);
    }
    response.status(202).json(result);
  } catch (error) {
    next(error);
  }
};

export const rebuildPreviewHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const result = await rebuildAdminPreview(String(request.params.id ?? ""));
    if ("error" in result) {
      return void response.status(result.error === "not_found" ? 404 : 409).json(result);
    }
    response.status(202).json(result);
  } catch (error) {
    next(error);
  }
};

export const previewStoresHandler = async (_request: Request, response: Response, next: NextFunction) => {
  try {
    const stores = await previewPoolReport();
    response.set("Cache-Control", "no-store").json({ ready: stores.filter((store) => store.ready).length, total: stores.length, stores });
  } catch (error) {
    next(error);
  }
};

export const listCustomersHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const { pageNumber, pageSize } = pageOf(request);
    response.json(await listCustomers(stringQuery(request.query.search), pageNumber, pageSize));
  } catch (error) {
    next(error);
  }
};

export const getCustomerHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await getCustomer(String(request.params.email ?? ""));
    if (!found) return void response.status(404).json({ error: "not_found" });
    response.json(found);
  } catch (error) {
    next(error);
  }
};

export const listJobsHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const { pageNumber, pageSize } = pageOf(request);
    response.json(await listAdminJobs({ name: stringQuery(request.query.name), state: stringQuery(request.query.state), pageNumber, pageSize }));
  } catch (error) {
    next(error);
  }
};

const isSelf = (request: Request) => {
  const actor = request.user as User | undefined;
  return Boolean(actor?._id && actor._id.toString() === String(request.params.userId));
};

export const listUsersHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const { pageNumber, pageSize } = pageOf(request);
    response.json(await listAdminUsers(stringQuery(request.query.search), pageNumber, pageSize));
  } catch (error) {
    next(error);
  }
};

export const setRoleHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    if (isSelf(request)) return void response.status(403).json({ error: "cannot_change_self" });
    const updated = await setUserRole(String(request.params.userId), String(request.body?.role ?? ""));
    if (!updated) return void response.status(404).json({ error: "not_found" });
    if ("error" in updated) return void response.status(400).json(updated);
    response.json(updated);
  } catch (error) {
    next(error);
  }
};

export const blockUserHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    if (isSelf(request)) return void response.status(403).json({ error: "cannot_change_self" });
    const updated = await setUserBlocked(String(request.params.userId), true);
    if (!updated) return void response.status(404).json({ error: "not_found" });
    response.json(updated);
  } catch (error) {
    next(error);
  }
};

export const unblockUserHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const updated = await setUserBlocked(String(request.params.userId), false);
    if (!updated) return void response.status(404).json({ error: "not_found" });
    response.json(updated);
  } catch (error) {
    next(error);
  }
};

export const deleteUserHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    if (isSelf(request)) return void response.status(403).json({ error: "cannot_change_self" });
    const deleted = await deleteAdminUser(String(request.params.userId));
    if (!deleted) return void response.status(404).json({ error: "not_found" });
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
};

export { adminMarkPaidHandler, adminConnectDevStoreHandler };
