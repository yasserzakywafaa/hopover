import CONFIG from "../config";
import crypto from "crypto";
import twilio from "twilio";

export type PhoneOtpPurpose = "register" | "login";

interface DevOtpRecord {
  hashedCode: string;
  expiresAt: number;
  attempts: number;
}

const PHONE_NUMBER_REGEX = /^\+[1-9]\d{7,14}$/;
const DEV_OTP_STORE = new Map<string, DevOtpRecord>();

const twilioClient =
  CONFIG.TWILIO_ACCOUNT_SID && CONFIG.TWILIO_AUTH_TOKEN && CONFIG.TWILIO_VERIFY_SERVICE_SID
    ? twilio(CONFIG.TWILIO_ACCOUNT_SID, CONFIG.TWILIO_AUTH_TOKEN)
    : null;

const canUseDevFallback = () => CONFIG.IS_LOCAL || CONFIG.IS_DEV;

const hashOtpCode = (otpCode: string): string => crypto.createHash("sha256").update(otpCode).digest("hex");

const sendOtp = async (phoneNumber: string, purpose: PhoneOtpPurpose): Promise<void> => {
  const now = Date.now();
  DEV_OTP_STORE.forEach((record, key) => {
    if (record.expiresAt <= now) DEV_OTP_STORE.delete(key);
  });

  if (twilioClient && CONFIG.TWILIO_VERIFY_SERVICE_SID) {
    const verification = await twilioClient.verify.v2.services(CONFIG.TWILIO_VERIFY_SERVICE_SID).verifications.create({
      to: phoneNumber,
      channel: "sms",
    });
    if (verification.status !== "pending") throw new Error("Failed to send OTP with Twilio Verify.");
    return;
  }

  if (!canUseDevFallback()) {
    throw new Error("Phone OTP is not configured. Please set Twilio credentials first.");
  }

  const otpCode = String(Math.floor(Math.random() * 900000) + 100000);
  DEV_OTP_STORE.set(`${purpose}:${phoneNumber}`, {
    hashedCode: hashOtpCode(otpCode),
    expiresAt: Date.now() + CONFIG.PHONE_OTP_EXPIRY_SECONDS * 1000,
    attempts: 0,
  });
  console.info(`🔐 [PhoneOtpService] DEV OTP for ${phoneNumber} (${purpose}): ${otpCode}`);
};

const verifyOtp = async (phoneNumber: string, otpCode: string, purpose: PhoneOtpPurpose): Promise<boolean> => {
  if (twilioClient && CONFIG.TWILIO_VERIFY_SERVICE_SID) {
    const check = await twilioClient.verify.v2
      .services(CONFIG.TWILIO_VERIFY_SERVICE_SID)
      .verificationChecks.create({ to: phoneNumber, code: otpCode.trim() });
    return check.status === "approved";
  }
  if (!canUseDevFallback()) {
    throw new Error("Phone OTP is not configured. Please set Twilio credentials first.");
  }
  const key = `${purpose}:${phoneNumber}`;
  const record = DEV_OTP_STORE.get(key);
  if (!record || record.expiresAt <= Date.now()) {
    DEV_OTP_STORE.delete(key);
    return false;
  }
  const attempts = record.attempts + 1;
  if (attempts > CONFIG.PHONE_OTP_MAX_ATTEMPTS) {
    DEV_OTP_STORE.delete(key);
    return false;
  }
  if (record.hashedCode === hashOtpCode(otpCode.trim())) {
    DEV_OTP_STORE.delete(key);
    return true;
  }
  DEV_OTP_STORE.set(key, { ...record, attempts });
  return false;
};

export const PhoneOtpService = {
  normalizePhoneNumber: (raw: string): string => {
    const compact = raw.trim().replace(/[\s()-]/g, "");
    return compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
  },
  isValidPhoneNumber: (phoneNumber: string): boolean => PHONE_NUMBER_REGEX.test(phoneNumber),
  sendOtp,
  verifyOtp,
};
