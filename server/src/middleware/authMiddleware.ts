import { DBCollectionsEnum, getDocumentFromDb } from "../models/mongoDb";
import { Request, RequestHandler } from "express";
import { ObjectId } from "mongodb";
import { TokenService } from "../services/tokenService";
import { User } from "../models/types/user";
import { createCookieAuthMiddleware, TokenPayload } from "@yasserzakywafaa/server-core";
import { ACCOUNT_BLOCKED_CODE, ACCOUNT_BLOCKED_MESSAGE, isAccountBlocked } from "../utils/accountStatus";

export interface AuthenticatedRequest extends Request {
  user?: User;
}

const coreAuthMiddleware = createCookieAuthMiddleware<User, TokenPayload>({
  tokenService: TokenService,
  resolveUser: async (decoded) =>
    (await getDocumentFromDb(new ObjectId(decoded.userId), DBCollectionsEnum.users)) as User,
  messages: {
    missingToken: "No access token provided",
    invalidToken: "Invalid access token",
    userNotFound: "User not found",
  },
  clearCookiesOnFailure: false,
  resolverErrors: "unauthorized",
});

const rejectBlockedAccount: RequestHandler = (request, response, next) => {
  const { user } = request as AuthenticatedRequest;
  if (isAccountBlocked(user)) {
    TokenService.clearTokenCookies(response);
    response.status(401).json({ message: ACCOUNT_BLOCKED_MESSAGE, code: ACCOUNT_BLOCKED_CODE });
    return;
  }
  next();
};

export const authMiddleware: RequestHandler = (request, response, next) => {
  const { accessToken } = TokenService.extractTokenFromCookies(request);
  if (!accessToken) {
    TokenService.clearTokenCookies(response);
    response.status(401).json({ message: "No access token provided" });
    return;
  }

  coreAuthMiddleware(request, response, (error?: unknown) => {
    if (error) {
      next(error);
      return;
    }
    rejectBlockedAccount(request, response, next);
  });
};
