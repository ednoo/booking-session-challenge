import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { HoldConfig } from "./holds.service.ts";
import { startHarness, type Harness } from "./harness.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

type Student = Awaited<ReturnType<Harness["student"]>>;

const hold = (student: Student, blockId: string) => h.api("POST", "/holds", student, { blockId });
const book = (student: Student, blockId: string) =>
  h.api("POST", "/sessions", student, { blockId });
const slots = (as: Student, coachId: string) =>
  h.api<{ blockId: string; held: boolean }[]>(
    "GET",
    `/coaches/${coachId}/slots?week=2026-11-30`,
    as,
  );

async function openSlot() {
  const coach = await h.user("coach");
  return { coach, block: await h.block(coach.id, "2026-12-03T15:00:00Z") };
}

test("First hold wins under concurrency", async () => {
  const [a, b] = [await h.student(), await h.student()];
  const { block } = await openSlot();

  const results = await Promise.all([hold(a, block.id), hold(b, block.id)]);

  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(results.find((r) => r.status === 409)?.body.error).toBe("SlotHeld");
});

test("Hold expires", async () => {
  const [a, b] = [await h.student(), await h.student()];
  const { block } = await openSlot();
  h.get(HoldConfig).ttlMs = 200;
  expect((await hold(a, block.id)).status).toBe(201);

  await new Promise((resolve) => setTimeout(resolve, 350));

  expect((await hold(b, block.id)).status).toBe(201);
});

test("New hold replaces the old one", async () => {
  const [a, b] = [await h.student(), await h.student()];
  const coach = await h.user("coach");
  const one = await h.block(coach.id, "2026-12-03T15:00:00Z");
  const two = await h.block(coach.id, "2026-12-03T17:00:00Z");
  await hold(a, one.id);

  expect((await hold(a, two.id)).status).toBe(201);

  expect((await hold(b, one.id)).status).toBe(201);
  expect((await hold(b, two.id)).body.error).toBe("SlotHeld");
});

test("Other student's hold blocks booking", async () => {
  const [a, b] = [await h.student(), await h.student()];
  const { coach, block } = await openSlot();
  await hold(a, block.id);

  const refused = await book(b, block.id);

  expect(refused.status).toBe(409);
  expect(refused.body.error).toBe("SlotHeld");
  expect((await slots(b, coach.id)).body).toMatchObject([{ blockId: block.id, held: true }]);
  expect((await slots(a, coach.id)).body).toMatchObject([{ blockId: block.id, held: false }]);
});

test("Holder books and the hold is released", async () => {
  const [a, b] = [await h.student(), await h.student()];
  const { block } = await openSlot();
  await hold(a, block.id);

  expect((await book(a, block.id)).status).toBe(201);

  // Reopen the slot behind the API's back: a leftover hold would still block student B.
  await h.prisma.schedulingSession.deleteMany();
  expect((await hold(b, block.id)).status).toBe(201);
});

test("A booked slot cannot be held, so the booker's retry stays idempotent", async () => {
  const [a, b] = [await h.student(), await h.student()];
  const { block } = await openSlot();
  expect((await book(a, block.id)).status).toBe(201);

  const refused = await hold(b, block.id);
  const retry = await book(a, block.id);

  expect(refused).toMatchObject({ status: 409, body: { error: "SlotTaken" } });
  expect(retry.status).toBe(200);
});
