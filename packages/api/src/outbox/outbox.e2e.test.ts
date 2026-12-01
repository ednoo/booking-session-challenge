import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Harness } from "../scheduling/harness.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

test("A recorded event is delivered once", async () => {
  const delivered: string[] = [];
  h.relay.subscribe("Probe", (event) => {
    delivered.push(event.id);
    return Promise.resolve();
  });
  const event = await h.prisma.outboxEvent.create({ data: { type: "Probe", payload: {} } });

  await h.relay.drain();
  await h.relay.drain();

  expect(delivered).toEqual([event.id]);
});

test("A failed run does not stop later runs", async () => {
  const delivered: string[] = [];
  h.relay.subscribe("Broken", () => Promise.reject(new Error("boom")));
  h.relay.subscribe("Fine", (event) => {
    delivered.push(event.id);
    return Promise.resolve();
  });
  await h.prisma.outboxEvent.create({ data: { type: "Broken", payload: {} } });
  await expect(h.relay.drain()).rejects.toThrow("boom");
  await h.prisma.outboxEvent.deleteMany();
  const fine = await h.prisma.outboxEvent.create({ data: { type: "Fine", payload: {} } });

  await h.relay.drain();

  expect(delivered).toEqual([fine.id]);
});
