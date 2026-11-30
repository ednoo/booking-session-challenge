import { expect, test } from "vitest";
import { healthSchema } from "./health.ts";

test("health contract accepts an ok status", () => {
  expect(healthSchema.parse({ status: "ok" })).toEqual({ status: "ok" });
});

test("health contract rejects anything else", () => {
  expect(() => healthSchema.parse({ status: "down" })).toThrow();
  expect(() => healthSchema.parse({})).toThrow();
});
