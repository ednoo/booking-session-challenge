import { expect, test } from "vitest";
import { enrollmentStatusSchema, studentEnrollmentSchema } from "./enrollment.ts";

const id = "5f0c4e9e-6b1b-4f43-9a52-0e3f4f1c8a10";

test("both statuses are accepted", () => {
  for (const status of ["active", "suspended"]) {
    expect(enrollmentStatusSchema.parse(status)).toBe(status);
  }
});

test("an unknown status is rejected", () => {
  expect(() => enrollmentStatusSchema.parse("expelled")).toThrow();
});

test("a student enrollment needs a UUID id and a known status", () => {
  expect(studentEnrollmentSchema.parse({ studentId: id, status: "active" })).toEqual({
    studentId: id,
    status: "active",
  });
  expect(() => studentEnrollmentSchema.parse({ studentId: "nope", status: "active" })).toThrow();
  expect(() => studentEnrollmentSchema.parse({ studentId: id, status: "gone" })).toThrow();
});
