import { expect, test } from "vitest";
import { roleSchema, userSchema } from "./user.ts";

const user = {
  id: "5f0c4e9e-6b1b-4f43-9a52-0e3f4f1c8a10",
  name: "Alex",
  role: "student",
  timeZone: "America/Toronto",
};

test("every role is accepted", () => {
  for (const role of ["student", "coach", "enrollment", "admin"]) {
    expect(roleSchema.parse(role)).toBe(role);
  }
});

test("an unknown role is rejected", () => {
  expect(() => roleSchema.parse("owner")).toThrow();
});

test("a user with an IANA time zone is accepted", () => {
  expect(userSchema.parse(user)).toEqual(user);
});

test("UTC is accepted as a time zone", () => {
  expect(userSchema.parse({ ...user, timeZone: "UTC" }).timeZone).toBe("UTC");
});

test("a time zone that is not an IANA name is rejected", () => {
  expect(() => userSchema.parse({ ...user, timeZone: "Mars/Olympus" })).toThrow();
  expect(() => userSchema.parse({ ...user, timeZone: "EST5EDT-ish" })).toThrow();
  expect(() => userSchema.parse({ ...user, timeZone: "america/toronto" })).toThrow();
  expect(() => userSchema.parse({ ...user, timeZone: "+05:00" })).toThrow();
  expect(() => userSchema.parse({ ...user, timeZone: "EST5EDT" })).toThrow();
});

test("a malformed id or empty name is rejected", () => {
  expect(() => userSchema.parse({ ...user, id: "nope" })).toThrow();
  expect(() => userSchema.parse({ ...user, name: "" })).toThrow();
});
