import { createHmac, timingSafeEqual } from "node:crypto";

export const TOKEN_LIFETIME_MS = 8 * 60 * 60 * 1000;

/** `base64url("<userId>.<expiresAtMs>").base64url(HMAC-SHA256(payload))`. The clock is injected. */
export function signToken(userId: string, secret: string, nowMs: number): string {
  const payload = Buffer.from(`${userId}.${nowMs + TOKEN_LIFETIME_MS}`).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/** The user id when the token is genuine and unexpired, otherwise null. */
export function verifyToken(token: string, secret: string, nowMs: number): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload = "", signature = ""] = parts;
  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  const [userId, expiresAt] = Buffer.from(payload, "base64url").toString().split(".");
  if (userId === undefined || expiresAt === undefined) return null;
  return nowMs < Number(expiresAt) ? userId : null;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function authSecret(): string {
  const secret = process.env["AUTH_SECRET"];
  if (secret === undefined || secret === "") throw new Error("AUTH_SECRET is not set");
  return secret;
}
