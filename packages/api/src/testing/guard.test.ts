import { describe, expect, test } from "vitest";
import { assertTestEnvironment } from "./guard.ts";

const safe = {
  DATABASE_URL: "postgresql://challenge:challenge@db:5432/challenge_test",
  REDIS_URL: "redis://redis:6379/1",
};

describe("test environment guard", () => {
  test("accepts the test database and Redis database 1", () => {
    expect(() => assertTestEnvironment(safe)).not.toThrow();
  });

  test("accepts a test database URL that carries query parameters", () => {
    const env = { ...safe, DATABASE_URL: `${safe.DATABASE_URL}?schema=public` };
    expect(() => assertTestEnvironment(env)).not.toThrow();
  });

  test("refuses the development database", () => {
    const env = { ...safe, DATABASE_URL: "postgresql://challenge:challenge@db:5432/challenge_dev" };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*challenge_dev/i);
  });

  test("refuses another database whose name merely ends in _test", () => {
    const env = {
      ...safe,
      DATABASE_URL: "postgresql://challenge:challenge@db:5432/challenge_x_test",
    };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*challenge_x_test/i);
  });

  test("refuses a database on a host outside the local stack", () => {
    const env = {
      ...safe,
      DATABASE_URL: "postgresql://u:p@prod-db.example.com:5432/challenge_test",
    };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*prod-db/i);
  });

  test("refuses a Redis on a host outside the local stack", () => {
    const env = { ...safe, REDIS_URL: "redis://shared-host:6379/1" };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*shared-host/i);
  });

  test("refuses a missing DATABASE_URL", () => {
    const env = { REDIS_URL: safe.REDIS_URL };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*DATABASE_URL/i);
  });

  test("refuses Redis database 0", () => {
    const env = { ...safe, REDIS_URL: "redis://redis:6379/0" };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*REDIS_URL/i);
  });

  test("refuses a Redis URL with no database selected", () => {
    const env = { ...safe, REDIS_URL: "redis://redis:6379" };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*REDIS_URL/i);
  });

  test("refuses a missing REDIS_URL", () => {
    const env = { DATABASE_URL: safe.DATABASE_URL };
    expect(() => assertTestEnvironment(env)).toThrow(/test environment guard.*REDIS_URL/i);
  });
});
