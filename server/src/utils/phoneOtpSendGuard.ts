/**
 * The slice of move-pi's phone OTP guard that the static bypass needs:
 * a typed rate-limit error and the 429 body the login routes return.
 */

export type OtpRateLimitCode =
  | "OTP_SEND_COOLDOWN"
  | "OTP_TWILIO_MAX_SENDS"
  | "OTP_TWILIO_MAX_CHECKS";

export class OtpRateLimitError extends Error {
  readonly code: OtpRateLimitCode;
  readonly retryAfterSeconds?: number;

  constructor(code: OtpRateLimitCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "OtpRateLimitError";
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface OtpRateLimitResponse {
  status: 429;
  retryAfterSeconds?: number;
  body: { message: string; code: OtpRateLimitCode; retryAfterSeconds?: number };
}

export const getOtpRateLimitResponse = (error: unknown): OtpRateLimitResponse | null => {
  if (!(error instanceof OtpRateLimitError)) return null;
  return {
    status: 429,
    retryAfterSeconds: error.retryAfterSeconds,
    body: {
      message: error.message,
      code: error.code,
      ...(error.retryAfterSeconds && { retryAfterSeconds: error.retryAfterSeconds }),
    },
  };
};
