import { expect, test } from "vitest";
import { signToken, TOKEN_LIFETIME_MS, verifyToken } from "./token.ts";

const secret = "test-secret";
const userId = "00000000-0000-4000-8000-000000000001";
const issuedAt = Date.UTC(2026, 0, 1);

function replacePayload(token: string, edit: (payload: string) => string): string {
  const [payload = "", signature = ""] = token.split(".");
  const edited = Buffer.from(edit(Buffer.from(payload, "base64url").toString())).toString(
    "base64url",
  );
  return `${edited}.${signature}`;
}

test("a signed token verifies back to its user id", () => {
  const token = signToken(userId, secret, issuedAt);
  expect(verifyToken(token, secret, issuedAt + 1000)).toBe(userId);
});

test("a token with an edited user id is refused", () => {
  const token = signToken(userId, secret, issuedAt);
  const forged = replacePayload(token, (payload) =>
    payload.replace(userId, "00000000-0000-4000-8000-000000000031"),
  );
  expect(verifyToken(forged, secret, issuedAt)).toBeNull();
});

test("a token with an edited expiry is refused", () => {
  const token = signToken(userId, secret, issuedAt);
  const forged = replacePayload(token, (payload) => payload.replace(/\.\d+$/, ".99999999999999"));
  expect(verifyToken(forged, secret, issuedAt)).toBeNull();
});

test("a token is refused once its eight hours are over", () => {
  const token = signToken(userId, secret, issuedAt);
  expect(TOKEN_LIFETIME_MS).toBe(8 * 60 * 60 * 1000);
  expect(verifyToken(token, secret, issuedAt + TOKEN_LIFETIME_MS - 1)).toBe(userId);
  expect(verifyToken(token, secret, issuedAt + TOKEN_LIFETIME_MS)).toBeNull();
});

test("a token signed with another secret is refused", () => {
  const token = signToken(userId, "other-secret", issuedAt);
  expect(verifyToken(token, secret, issuedAt)).toBeNull();
});

test.each(["", "garbage", "a.b.c", "....", "!!!.???"])("garbage %j is refused", (garbage) => {
  expect(verifyToken(garbage, secret, issuedAt)).toBeNull();
});
