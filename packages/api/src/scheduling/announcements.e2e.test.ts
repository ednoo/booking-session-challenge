import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

const events = (type: string) => h.prisma.outboxEvent.findMany({ where: { type } });

test("Booking records an event", async () => {
  const student = await h.student();
  const coach = await h.user("coach");
  const block = await h.block(coach.id, "2026-12-03T12:00:00Z");

  const { status, body } = await h.api("POST", "/sessions", student, { blockId: block.id });

  expect(status).toBe(201);
  const recorded = await events("SessionBooked");
  expect(recorded.map((event) => event.payload)).toEqual([
    {
      sessionId: body.id,
      studentId: student.id,
      coachId: coach.id,
      startsAt: "2026-12-03T12:00:00.000Z",
    },
  ]);
});

test("Booking the same slot again records nothing", async () => {
  const student = await h.student();
  const coach = await h.user("coach");
  const block = await h.block(coach.id, "2026-12-03T12:00:00Z");
  await h.api("POST", "/sessions", student, { blockId: block.id });

  const again = await h.api("POST", "/sessions", student, { blockId: block.id });

  expect(again.status).toBe(200);
  expect(await events("SessionBooked")).toHaveLength(1);
});

test("A refused booking records nothing", async () => {
  const student = await h.student("suspended");
  const coach = await h.user("coach");
  const block = await h.block(coach.id, "2026-12-03T12:00:00Z");

  const { status } = await h.api("POST", "/sessions", student, { blockId: block.id });

  expect(status).toBe(403);
  expect(await events("SessionBooked")).toHaveLength(0);
});

test("Cancelling records an event", async () => {
  const student = await h.student();
  const coach = await h.user("coach");
  const block = await h.block(coach.id, "2026-12-03T12:00:00Z");
  const session = await h.session(block.id, student.id);

  const { status } = await h.api("POST", `/sessions/${session.id}/cancel`, student);

  expect(status).toBe(200);
  const recorded = await events("SessionCancelled");
  expect(recorded.map((event) => event.payload)).toEqual([
    {
      sessionId: session.id,
      studentId: student.id,
      coachId: coach.id,
      startsAt: "2026-12-03T12:00:00.000Z",
      reason: "student_cancelled",
    },
  ]);
});

test("A refused or repeated cancel records nothing", async () => {
  const student = await h.student();
  const coach = await h.user("coach");
  const soon = await h.session((await h.block(coach.id, "2026-12-02T09:00:00Z")).id, student.id);
  const done = await h.session(
    (await h.block(coach.id, "2026-12-05T09:00:00Z")).id,
    student.id,
    "cancelled",
  );

  const late = await h.api("POST", `/sessions/${soon.id}/cancel`, student);
  const repeat = await h.api("POST", `/sessions/${done.id}/cancel`, student);

  expect(late.status).toBe(409);
  expect(repeat.status).toBe(200);
  expect(await events("SessionCancelled")).toHaveLength(0);
});
