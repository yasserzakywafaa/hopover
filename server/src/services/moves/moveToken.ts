import { createHash, randomBytes } from "crypto";

/** 32 random bytes, URL-safe: the private, unguessable move link. */
export const createMoveToken = (): string => randomBytes(32).toString("base64url");

export const hashMoveToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

export const isWellFormedToken = (token: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(token);
