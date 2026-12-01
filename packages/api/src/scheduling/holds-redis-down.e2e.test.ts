import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness.ts";

let h: Harness;
// Nothing listens on port 1.
beforeAll(async () => (h = await startHarness({ redisUrl: "redis://127.0.0.1:1/1" })));
beforeEach(() => h.reset());
afterAll(() => h.close());

test("Redis down", async () => {
  const [a, b, c] = [await h.student(), await h.student(), await h.student()];
  const coach = await h.user("coach");
  const block = await h.block(coach.id, "2026-12-03T15:00:00Z");

  const started = Date.now();
  const results = await Promise.all([
    h.api("POST", "/sessions", a, { blockId: block.id }),
    h.api("POST", "/sessions", b, { blockId: block.id }),
    h.api("POST", "/holds", c, { blockId: block.id }),
  ]);

  expect(
    results
      .slice(0, 2)
      .map((r) => r.status)
      .sort(),
  ).toEqual([201, 409]);
  expect(results.find((r) => r.status === 409)?.body.error).toBe("SlotTaken");
  expect(results[2]).toMatchObject({ status: 503, body: { error: "HoldsUnavailable" } });
  expect(await h.prisma.schedulingSession.count()).toBe(1);
  expect(Date.now() - started).toBeLessThan(2000);
});
