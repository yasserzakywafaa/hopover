/**
 * Static login code for a short, configured list of admin phone numbers.
 *
 * For when SMS cannot reach an admin (e.g. travelling where the SMS provider
 * cannot deliver). Entirely config-driven and off by default: unless both
 * `OTP_BYPASS_PHONES` and `OTP_BYPASS_CODE` are set and valid, login OTP goes
 * through the provider exactly as before.
 *
 * Login only. Registration never consults this, so it can never create an
 * account, and a listed number only gets in when its existing account is an
 * active admin. The numbers and the code live in the environment, never here.
 */

import crypto from "crypto";
import { User, UserRole, UserStatus } from "../models/types/user";
import { OtpRateLimitError } from "../utils/phoneOtpSendGuard";

/** Same length as the codes the provider sends. */
const BYPASS_CODE_REGEX = /^\d{6}$/;
const E164_REGEX = /^\+[1-9]\d{7,14}$/;

export const BYPASS_MAX_WRONG_ATTEMPTS = 5;
export const BYPASS_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export interface OtpBypassConfig {
  phones: ReadonlySet<string>;
  codeDigest: Buffer;
}

const digest = (value: string): Buffer =>
  crypto.createHash("sha256").update(value).digest();

/**
 * The bypass settings, or null when the feature is off. Each number is
 * normalized the way the OTP flow normalizes what a user types; invalid
 * entries are dropped. Values are never logged.
 */
export const parseOtpBypassConfig = (
  rawPhones: string | undefined,
  rawCode: string | undefined,
  normalizePhoneNumber: (raw: string) => string,
): OtpBypassConfig | null => {
  const phonesSet = !!rawPhones?.trim();
  const codeSet = !!rawCode?.trim();
  if (!phonesSet && !codeSet) return null;

  const entries = (rawPhones || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const phones = new Set(
    entries
      .map((entry) => normalizePhoneNumber(entry))
      .filter((phone) => E164_REGEX.test(phone)),
  );
  const code = (rawCode || "").trim();

  if (phones.size === 0 || !BYPASS_CODE_REGEX.test(code)) {
    console.warn(
      "⚠️  OTP bypass is off: OTP_BYPASS_PHONES and OTP_BYPASS_CODE must both be set (valid numbers, 6-digit code).",
    );
    return null;
  }
  if (phones.size < entries.length) {
    console.warn(
      `⚠️  OTP bypass: ignored ${entries.length - phones.size} invalid number(s) in OTP_BYPASS_PHONES.`,
    );
  }
  console.info(`🔓 OTP bypass enabled for ${phones.size} number(s).`);
  return { phones, codeDigest: digest(code) };
};

/** Only an existing, active admin account can sign in with the static code. */
export const isBypassEligibleUser = (
  user: Pick<User, "role" | "status"> | null | undefined,
): boolean =>
  !!user && user.role === UserRole.admin && user.status === UserStatus.active;

/** Last three digits only — never the full number. */
export const maskPhone = (phone: string): string => `…${phone.slice(-3)}`;

export interface OtpBypass {
  isListed(phone: string): boolean;
  /**
   * For a listed number: true only for the right code on an active admin
   * account. Wrong codes are capped per number; past the cap this throws the
   * same rate-limit error the provider's own limit produces.
   */
  verify(
    phone: string,
    code: string,
    user: Pick<User, "role" | "status"> | null | undefined,
  ): boolean;
}

export const createOtpBypass = (
  config: OtpBypassConfig,
  options: { now?: () => number } = {},
): OtpBypass => {
  const now = options.now ?? Date.now;
  const wrongAttempts = new Map<string, { count: number; since: number }>();

  const recordWrongAttempt = (phone: string) => {
    const entry = wrongAttempts.get(phone);
    if (!entry || now() - entry.since > BYPASS_ATTEMPT_WINDOW_MS) {
      wrongAttempts.set(phone, { count: 1, since: now() });
    } else {
      entry.count++;
    }
  };

  return {
    isListed: (phone) => config.phones.has(phone),

    verify: (phone, code, user) => {
      const entry = wrongAttempts.get(phone);
      if (
        entry &&
        now() - entry.since <= BYPASS_ATTEMPT_WINDOW_MS &&
        entry.count >= BYPASS_MAX_WRONG_ATTEMPTS
      ) {
        throw new OtpRateLimitError(
          "OTP_TWILIO_MAX_CHECKS",
          "Too many incorrect codes were entered. Please request a new code and use the latest SMS.",
        );
      }

      const codeMatches = crypto.timingSafeEqual(
        digest(String(code ?? "").trim()),
        config.codeDigest,
      );
      if (!codeMatches || !isBypassEligibleUser(user)) {
        recordWrongAttempt(phone);
        return false;
      }

      wrongAttempts.delete(phone);
      console.info(`🔓 OTP bypass used (${maskPhone(phone)})`);
      return true;
    },
  };
};

export interface LoginOtpProvider {
  sendOtp(phone: string, purpose: "login"): Promise<void>;
  verifyOtp(phone: string, code: string, purpose: "login"): Promise<boolean>;
}

/**
 * Login OTP send/verify. Listed numbers use the static code and never reach
 * the provider; every other number — and every number when the bypass is off —
 * takes the provider path exactly as before.
 */
export const createLoginOtpGate = (
  bypass: OtpBypass | null,
  provider: LoginOtpProvider,
) => ({
  send: async (phone: string): Promise<void> => {
    if (bypass?.isListed(phone)) return;
    await provider.sendOtp(phone, "login");
  },
  verify: async (
    phone: string,
    code: string,
    user: Pick<User, "role" | "status"> | null | undefined,
  ): Promise<boolean> => {
    if (bypass?.isListed(phone)) return bypass.verify(phone, code, user);
    return provider.verifyOtp(phone, code, "login");
  },
});
