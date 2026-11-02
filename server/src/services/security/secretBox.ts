import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";

import CONFIG from "../../config";

/**
 * Secrets at rest (Shopify access tokens, Squarespace API keys, Theme Access
 * passwords, the move's private link): AES-256-GCM with a key derived from
 * ENCRYPTION_PASSWORD + ENCRYPTION_SALT. Format: v1.<iv>.<tag>.<ciphertext> (base64url).
 */
const DEV_PASSWORD = "hopover-local-dev-only";

let cachedKey: Buffer | null = null;
const key = (): Buffer => {
  if (cachedKey) return cachedKey;
  const password = process.env.ENCRYPTION_PASSWORD;
  const salt = process.env.ENCRYPTION_SALT ?? "hopover";
  if (!password && CONFIG.IS_PROD) throw new Error("ENCRYPTION_PASSWORD is not set");
  cachedKey = scryptSync(password || DEV_PASSWORD, salt, 32);
  return cachedKey;
};

export const encryptSecret = (plain: string): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
};

export const decryptSecret = (box: string): string => {
  const [version, iv, tag, data] = box.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unknown secret format");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
};

/** Short signed payloads (OAuth state): base64url(json).hmac, with an expiry. */
export const signPayload = (payload: Record<string, unknown>, ttlMs: number): string => {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString("base64url");
  const mac = createHmac("sha256", key()).update(body).digest("base64url");
  return `${body}.${mac}`;
};

export const verifyPayload = <T extends Record<string, unknown>>(signed: string): T | null => {
  const [body, mac] = signed.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", key()).update(body).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp: number };
    return payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
};
