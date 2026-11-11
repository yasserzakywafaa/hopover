import AuthController from "../controllers/AuthController";
import CONFIG from "../config";
import END_POINTS from "../models/endpoints";
import { RequestHandler, Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import rateLimit from "express-rate-limit";

const authRouter = Router();

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again later." },
});

const requireGoogle: RequestHandler = (_req, res, next) => {
  if (!CONFIG.GOOGLE_OAUTH_CLIENT_ID || !CONFIG.GOOGLE_OAUTH_CLIENT_SECRET) {
    res.status(503).json({ error: "google_not_configured" });
    return;
  }
  next();
};

const requireLinkedIn: RequestHandler = (_req, res, next) => {
  if (!CONFIG.LINKEDIN_CLIENT_ID || !CONFIG.LINKEDIN_CLIENT_SECRET) {
    res.status(503).json({ error: "linkedin_not_configured" });
    return;
  }
  next();
};

authRouter.get(END_POINTS.AUTH.GOOGLE, requireGoogle, AuthController.oauth2Google);
authRouter.get(END_POINTS.AUTH.GOOGLE_CALLBACK, requireGoogle, AuthController.oauth2GoogleCallback);
authRouter.get(END_POINTS.AUTH.LINKEDIN, requireLinkedIn, AuthController.oauth2LinkedIn);
authRouter.get(END_POINTS.AUTH.LINKEDIN_CALLBACK, requireLinkedIn, AuthController.oauth2LinkedInCallback);

authRouter.post(END_POINTS.AUTH.PHONE_REGISTER_SEND_OTP, otpLimiter, AuthController.sendPhoneRegisterOtp);
authRouter.post(END_POINTS.AUTH.PHONE_REGISTER_VERIFY_OTP, otpLimiter, AuthController.verifyPhoneRegisterOtp);
authRouter.post(END_POINTS.AUTH.PHONE_LOGIN_SEND_OTP, otpLimiter, AuthController.sendPhoneLoginOtp);
authRouter.post(END_POINTS.AUTH.PHONE_LOGIN_VERIFY_OTP, otpLimiter, AuthController.verifyPhoneLoginOtp);

authRouter.post(END_POINTS.AUTH.REFRESH_TOKEN, AuthController.refreshToken);
authRouter.post(END_POINTS.AUTH.LOGOUT, AuthController.logout);
authRouter.get(END_POINTS.AUTH.USER_INFO, authMiddleware, AuthController.getAuthUserInfo);
authRouter.post(END_POINTS.AUTH.UPDATE_USER_INFO, authMiddleware, AuthController.updateUserInfo);

export default authRouter;
