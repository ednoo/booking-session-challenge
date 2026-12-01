import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

type Student = Awaited<ReturnType<Harness["student"]>>;

const cancel = (student: Student, sessionId: string) =>
  h.api("POST", `/sessions/${sessionId}/cancel`, student);
const book = (student: Student, blockId: string) =>
  h.api("POST", "/sessions", student, { blockId });

/** A booked session for a fresh coach starting at `startsAt`. */
async function booked(student: Student, startsAt: string) {
  const coach = await h.user("coach");
  const block = await h.block(coach.id, startsAt);
  return { block, session: await h.session(block.id, student.id) };
}

const statusInDb = async (id: string) =>
  (await h.prisma.schedulingSession.findUniqueOrThrow({ where: { id } })).status;

test("Cancel well before the window closes", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-03T12:00:00Z"); // 48 hours ahead

  const { status, body } = await cancel(student, session.id);

  expect(status).toBe(200);
  expect(body.status).toBe("cancelled");
  expect(await statusInDb(session.id)).toBe("cancelled");
});

test("Exactly 24 hours before is allowed", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-10T15:00:00Z");
  h.clock.set("2026-12-09T15:00:00Z");

  expect((await cancel(student, session.id)).status).toBe(200);
  expect(await statusInDb(session.id)).toBe("cancelled");
});

test("One second late is refused", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-10T15:00:00Z");
  h.clock.set("2026-12-09T15:00:01Z");

  const { status, body } = await cancel(student, session.id);

  expect(status).toBe(409);
  expect(body.error).toBe("CancellationTooLate");
  expect(await statusInDb(session.id)).toBe("booked");
});

test("Another student books the reopened slot", async () => {
  const first = await h.student();
  const second = await h.student();
  const { block, session } = await booked(first, "2026-12-03T12:00:00Z");
  await cancel(first, session.id);

  expect((await book(second, block.id)).status).toBe(201);
  expect(await statusInDb(session.id)).toBe("cancelled");
});

test("Cancelling frees room under the cap", async () => {
  const student = await h.student();
  const sessions = [];
  for (const day of ["03", "04", "05"]) {
    sessions.push((await booked(student, `2026-12-${day}T12:00:00Z`)).session);
  }
  const coach = await h.user("coach");
  const extra = await h.block(coach.id, "2026-12-06T12:00:00Z");
  expect((await book(student, extra.id)).status).toBe(409);

  await cancel(student, sessions[0]?.id ?? "");

  expect((await book(student, extra.id)).status).toBe(201);
});

test("Another student cannot cancel", async () => {
  const owner = await h.student();
  const other = await h.student();
  const { session } = await booked(owner, "2026-12-03T12:00:00Z");

  expect((await cancel(other, session.id)).status).toBe(404);
  expect(await statusInDb(session.id)).toBe("booked");
});

test("Cancelling twice is a no-op", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-10T15:00:00Z");
  await cancel(student, session.id);
  h.clock.set("2026-12-10T10:00:00Z"); // the window has now passed

  const again = await cancel(student, session.id);

  expect(again.status).toBe(200);
  expect(again.body.status).toBe("cancelled");
});

test("Suspended student can still cancel", async () => {
  const student = await h.student("suspended");
  const { session } = await booked(student, "2026-12-05T12:00:00Z");

  expect((await cancel(student, session.id)).status).toBe(200);
  expect(await statusInDb(session.id)).toBe("cancelled");
});
