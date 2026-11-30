import { expect, test } from "vitest";
import { getHealth } from "./api.ts";

function fakeFetch(body: unknown): typeof fetch {
  return () => Promise.resolve(Response.json(body));
}

test("getHealth returns the parsed contract", async () => {
  expect(await getHealth("http://api", fakeFetch({ status: "ok" }))).toEqual({ status: "ok" });
});

test("getHealth rejects a response that breaks the contract", async () => {
  await expect(getHealth("http://api", fakeFetch({ status: "down" }))).rejects.toThrow();
});

test("getHealth asks the API's /health route", async () => {
  let requested = "";
  const spy: typeof fetch = (input) => {
    requested = input instanceof Request ? input.url : input.toString();
    return Promise.resolve(Response.json({ status: "ok" }));
  };
  await getHealth("http://api", spy);
  expect(requested).toBe("http://api/health");
});
