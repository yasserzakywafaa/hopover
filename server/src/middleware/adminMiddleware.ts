import { NextFunction, Request, Response } from "express";
import { User, UserRole } from "../models/types/user";

/** Must run after authMiddleware, which attaches request.user. */
export const adminMiddleware = (request: Request, response: Response, next: NextFunction): void => {
  const user = request.user as User | undefined;
  if (!user) {
    response.status(401).json({ message: "User not authenticated" });
    return;
  }
  if (user.role !== UserRole.admin) {
    response.status(403).json({ message: "Admin access required" });
    return;
  }
  next();
};
