import { AuthProviderEnum, User, getInitialUserData } from "../models/types";
import { NextFunction, Request, Response } from "express";
import {
  DBCollectionsEnum,
  createDocument,
  getDocumentByFieldFromDb,
  getDocumentFromDb,
  updateDocument,
} from "../models/mongoDb";
import CONFIG from "../config";
import { ObjectId } from "mongodb";
import { PhoneOtpService } from "../services/PhoneOtpService";
import { createLoginOtpGate, createOtpBypass, parseOtpBypassConfig } from "../services/otpBypass";
import { getOtpRateLimitResponse } from "../utils/phoneOtpSendGuard";
import { TokenService } from "../services/tokenService";
import { randomUUID } from "crypto";
import { pickSelfEditableUserFields } from "../utils/userUpdateFields";
import { ACCOUNT_BLOCKED_CODE, ACCOUNT_BLOCKED_MESSAGE, isAccountBlocked } from "../utils/accountStatus";
import passport from "passport";

const sendRedirectWithCookiesSet = (res: Response, redirectUrl: string) => {
  res.status(200);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const urlForMeta = redirectUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  res.send(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${urlForMeta}"><title>Signing in…</title></head><body><p>Signing you in. <a href="${redirectUrl}">Continue</a></p></body></html>`,
  );
};

const sanitizeUser = (user: User): Omit<User, "refreshToken"> => {
  const { refreshToken: _refreshToken, ...safe } = user;
  return safe;
};

const normalizePhone = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const normalized = PhoneOtpService.normalizePhoneNumber(raw);
  return PhoneOtpService.isValidPhoneNumber(normalized) ? normalized : null;
};

const isPhoneAuthConfiguredError = (message: string) => message.toLowerCase().includes("not configured");

const otpBypassConfig = parseOtpBypassConfig(
  CONFIG.OTP_BYPASS_PHONES,
  CONFIG.OTP_BYPASS_CODE,
  PhoneOtpService.normalizePhoneNumber,
);
const loginOtp = createLoginOtpGate(otpBypassConfig ? createOtpBypass(otpBypassConfig) : null, PhoneOtpService);

const sendPhoneOtpError = (res: Response, error: unknown, fallback: string) => {
  const rateLimited = getOtpRateLimitResponse(error);
  if (rateLimited) {
    if (rateLimited.retryAfterSeconds) res.setHeader("Retry-After", String(rateLimited.retryAfterSeconds));
    res.status(rateLimited.status).json(rateLimited.body);
    return;
  }
  const message = error instanceof Error ? error.message : fallback;
  res.status(isPhoneAuthConfiguredError(message) ? 503 : 500).json({ message });
};

const findOrCreateUser = async (oauthUser: Partial<User>): Promise<User | null> => {
  let user = (await getDocumentByFieldFromDb("userId", oauthUser.userId ?? "", DBCollectionsEnum.users)) as User | null;
  if (!user) {
    const created: User = {
      ...getInitialUserData(),
      userId: oauthUser.userId ?? "",
      email: oauthUser.email ?? "",
      name: oauthUser.name ?? { givenName: "", familyName: "" },
      picture: oauthUser.picture ?? "",
      provider: oauthUser.provider,
      verified: oauthUser.verified,
      refreshToken: oauthUser.refreshToken,
      lastLogin: new Date(),
    };
    const insertedId = await createDocument(created, DBCollectionsEnum.users);
    return { ...created, _id: insertedId };
  }

  const updated = (await updateDocument<User>(
    user._id!.toString(),
    {
      name: oauthUser.name,
      picture: oauthUser.picture,
      lastLogin: new Date(),
      ...(oauthUser.refreshToken ? { refreshToken: oauthUser.refreshToken } : {}),
    },
    DBCollectionsEnum.users,
  )) as User | null;
  return updated ?? user;
};

const oauthCallback = (provider: AuthProviderEnum) => async (req: Request, res: Response, next: NextFunction) => {
  passport.authenticate(provider, { session: false }, async (err: unknown, user: Partial<User> | false) => {
    try {
      if (err || !user) {
        return res.redirect(`${CONFIG.APP_URL}/login?error=${provider}_auth_failed`);
      }
      const dbUser = await findOrCreateUser(user);
      if (!dbUser?._id) throw new Error("Failed to create or find user");
      if (isAccountBlocked(dbUser)) {
        return res.redirect(`${CONFIG.APP_URL}/unauthorized?error=${ACCOUNT_BLOCKED_CODE}`);
      }
      const tokenPair = TokenService.generateTokenPair({
        userId: dbUser._id.toString(),
        email: dbUser.email,
      });
      TokenService.setTokenCookies(res, tokenPair);
      return sendRedirectWithCookiesSet(res, CONFIG.OAUTH_CALLBACK_URL(CONFIG.APP_URL, dbUser._id.toString(), provider));
    } catch (error) {
      console.error(`❌ ${provider} OAuth callback error:`, error);
      return res.redirect(`${CONFIG.APP_URL}/unauthorized?error=server_error`);
    }
  })(req, res, next);
};

const sendPhoneRegisterOtp = async (req: Request, res: Response) => {
  try {
    const phoneNumber = normalizePhone(req.body?.phoneNumber);
    if (!phoneNumber) return void res.status(400).json({ message: "Please provide a valid phone number in E.164 format." });
    const existing = await getDocumentByFieldFromDb("phoneNumber", phoneNumber, DBCollectionsEnum.users);
    if (existing) return void res.status(409).json({ message: "This phone number is already registered. Please login instead." });
    await PhoneOtpService.sendOtp(phoneNumber, "register");
    res.status(200).json({ message: "OTP sent successfully." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to send OTP.";
    res.status(isPhoneAuthConfiguredError(message) ? 503 : 500).json({ message });
  }
};

const verifyPhoneRegisterOtp = async (req: Request, res: Response) => {
  try {
    const phoneNumber = normalizePhone(req.body?.phoneNumber);
    const otpCode = typeof req.body?.otpCode === "string" ? req.body.otpCode.trim() : "";
    const firstName = typeof req.body?.firstName === "string" ? req.body.firstName.trim() : "";
    const lastName = typeof req.body?.lastName === "string" ? req.body.lastName.trim() : "";
    if (!phoneNumber) return void res.status(400).json({ message: "Please provide a valid phone number in E.164 format." });
    if (!/^\d{4,8}$/.test(otpCode)) return void res.status(400).json({ message: "Please provide a valid OTP code." });
    if (!firstName || !lastName) return void res.status(400).json({ message: "First and last name are required." });
    const existing = await getDocumentByFieldFromDb("phoneNumber", phoneNumber, DBCollectionsEnum.users);
    if (existing) return void res.status(409).json({ message: "This phone number is already registered. Please login instead." });
    if (!(await PhoneOtpService.verifyOtp(phoneNumber, otpCode, "register"))) {
      return void res.status(400).json({ message: "Invalid or expired OTP code." });
    }
    const created: User = {
      ...getInitialUserData(),
      userId: `phone-${randomUUID()}`,
      email: "",
      phoneNumber,
      phoneVerified: true,
      name: { givenName: firstName, familyName: lastName },
      provider: AuthProviderEnum.phone,
      verified: true,
      lastLogin: new Date(),
    };
    const insertedId = await createDocument(created, DBCollectionsEnum.users);
    const saved = { ...created, _id: insertedId };
    TokenService.setTokenCookies(res, TokenService.generateTokenPair({ userId: insertedId.toString(), email: "" }));
    res.status(201).json({ message: "Account created.", user: sanitizeUser(saved) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to verify OTP.";
    res.status(isPhoneAuthConfiguredError(message) ? 503 : 500).json({ message });
  }
};

const sendPhoneLoginOtp = async (req: Request, res: Response) => {
  try {
    const phoneNumber = normalizePhone(req.body?.phoneNumber);
    if (!phoneNumber) return void res.status(400).json({ message: "Please provide a valid phone number in E.164 format." });
    const existing = (await getDocumentByFieldFromDb("phoneNumber", phoneNumber, DBCollectionsEnum.users)) as User | null;
    if (!existing) return void res.status(404).json({ message: "No account found with this phone number. Please register." });
    if (isAccountBlocked(existing)) {
      return void res.status(403).json({ message: ACCOUNT_BLOCKED_MESSAGE, code: ACCOUNT_BLOCKED_CODE });
    }
    await loginOtp.send(phoneNumber);
    res.status(200).json({ message: "OTP sent successfully." });
  } catch (error) {
    sendPhoneOtpError(res, error, "Failed to send OTP.");
  }
};

const verifyPhoneLoginOtp = async (req: Request, res: Response) => {
  try {
    const phoneNumber = normalizePhone(req.body?.phoneNumber);
    const otpCode = typeof req.body?.otpCode === "string" ? req.body.otpCode.trim() : "";
    if (!phoneNumber) return void res.status(400).json({ message: "Please provide a valid phone number in E.164 format." });
    if (!/^\d{4,8}$/.test(otpCode)) return void res.status(400).json({ message: "Please provide a valid OTP code." });
    const existing = (await getDocumentByFieldFromDb("phoneNumber", phoneNumber, DBCollectionsEnum.users)) as User | null;
    if (!existing?._id) return void res.status(404).json({ message: "No account found with this phone number. Please register." });
    if (isAccountBlocked(existing)) {
      return void res.status(403).json({ message: ACCOUNT_BLOCKED_MESSAGE, code: ACCOUNT_BLOCKED_CODE });
    }
    if (!(await loginOtp.verify(phoneNumber, otpCode, existing))) {
      return void res.status(400).json({ message: "Invalid or expired OTP code." });
    }
    const updated = (await updateDocument<User>(
      existing._id.toString(),
      { lastLogin: new Date(), phoneVerified: true, verified: true, provider: existing.provider || AuthProviderEnum.phone },
      DBCollectionsEnum.users,
    )) as User | null;
    const user = updated ?? existing;
    TokenService.setTokenCookies(res, TokenService.generateTokenPair({ userId: user._id!.toString(), email: user.email || "" }));
    res.status(200).json({ message: "Login successful.", user: sanitizeUser(user) });
  } catch (error) {
    sendPhoneOtpError(res, error, "Failed to verify OTP.");
  }
};

const refreshToken = async (req: Request, res: Response) => {
  try {
    const { refreshToken: token } = TokenService.extractTokenFromCookies(req);
    if (!token) return void res.status(401).json({ message: "No refresh token provided" });
    const decoded = TokenService.verifyRefreshToken(token);
    const user = (await getDocumentFromDb(new ObjectId(decoded.userId), DBCollectionsEnum.users)) as User | null;
    if (!user?._id) return void res.status(401).json({ message: "User not found" });
    if (isAccountBlocked(user)) {
      TokenService.clearTokenCookies(res);
      return void res.status(401).json({ message: ACCOUNT_BLOCKED_MESSAGE, code: ACCOUNT_BLOCKED_CODE });
    }
    TokenService.setTokenCookies(res, TokenService.generateTokenPair({ userId: user._id.toString(), email: user.email }));
    res.status(200).json({ message: "Token refreshed successfully" });
  } catch {
    res.status(401).json({ message: "Invalid refresh token" });
  }
};

const logout = (_req: Request, res: Response) => {
  TokenService.clearTokenCookies(res);
  res.status(200).json({ message: "Logged out successfully" });
};

const getAuthUserInfo = async (req: Request, res: Response) => {
  try {
    const { accessToken } = TokenService.extractTokenFromCookies(req);
    if (!accessToken) return void res.status(401).json({ message: "No access token provided" });
    const decoded = TokenService.verifyAccessToken(accessToken);
    const user = (await getDocumentFromDb(new ObjectId(decoded.userId), DBCollectionsEnum.users)) as User | null;
    if (!user) return void res.status(401).json({ message: "User not found" });
    res.status(200).json(sanitizeUser(user));
  } catch {
    res.status(401).json({ message: "Invalid access token" });
  }
};

const updateUserInfo = async (request: Request, response: Response) => {
  const user = request.user as User | undefined;
  if (!user?._id) return void response.status(401).json({ message: "Not authenticated" });
  const updates = pickSelfEditableUserFields(request.body?.userInfoToUpdate);
  if (Object.keys(updates).length === 0) return void response.status(400).json({ message: "No editable fields provided" });
  const updated = (await updateDocument<User>(user._id.toString(), updates, DBCollectionsEnum.users)) as User | null;
  if (!updated) return void response.status(500).json({ message: "Failed to update user information" });
  response.status(200).json(sanitizeUser(updated));
};

const AuthController = {
  oauth2Google: (req: Request, res: Response, next: NextFunction) =>
    passport.authenticate(AuthProviderEnum.google, {
      session: false,
      failureRedirect: `${CONFIG.APP_URL}/unauthorized?error=google_auth_failed`,
    })(req, res, next),
  oauth2GoogleCallback: oauthCallback(AuthProviderEnum.google),
  oauth2LinkedIn: (req: Request, res: Response, next: NextFunction) =>
    passport.authenticate(AuthProviderEnum.linkedin, {
      session: false,
      failureRedirect: `${CONFIG.APP_URL}/unauthorized?error=linkedin_auth_failed`,
    })(req, res, next),
  oauth2LinkedInCallback: oauthCallback(AuthProviderEnum.linkedin),
  sendPhoneRegisterOtp,
  verifyPhoneRegisterOtp,
  sendPhoneLoginOtp,
  verifyPhoneLoginOtp,
  refreshToken,
  logout,
  getAuthUserInfo,
  updateUserInfo,
};

export default AuthController;
