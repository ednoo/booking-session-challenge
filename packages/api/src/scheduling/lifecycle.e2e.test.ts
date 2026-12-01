import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

type Student = Awaited<ReturnType<Harness["student"]>>;

async function staff() {
  return h.user("enrollment");
}
const suspend = async (id: string) =>
  h.api("POST", `/enrollment/students/${id}/suspend`, await staff());
const events = (type: string) => h.prisma.outboxEvent.findMany({ where: { type } });
const statusOf = async (id: string) =>
  (await h.prisma.schedulingSession.findUniqueOrThrow({ where: { id } })).status;

/** A booked session with a fresh coach, starting at `startsAt`. */
async function booked(student: Student, startsAt: string) {
  const coach = await h.user("coach");
  const block = await h.block(coach.id, startsAt);
  return { coach, block, session: await h.session(block.id, student.id) };
}

test("Suspension records an event", async () => {
  const student = await h.student();

  const { status } = await suspend(student.id);

  expect(status).toBe(200);
  const recorded = await events("StudentSuspended");
  expect(recorded.map((event) => event.payload)).toEqual([{ studentId: student.id }]);
});

test("Suspending an unknown student records nothing", async () => {
  const { status } = await suspend("00000000-0000-4000-8000-000000000000");

  expect(status).toBe(404);
  expect(await events("StudentSuspended")).toEqual([]);
});

test("Upcoming sessions are cancelled and slots reopen", async () => {
  const student = await h.student();
  const other = await h.student();
  const a = await booked(student, "2026-12-05T15:00:00Z");
  const b = await booked(student, "2026-12-06T15:00:00Z");
  const past = await booked(student, "2026-11-30T15:00:00Z");
  const others = await booked(other, "2026-12-05T15:00:00Z");
  await suspend(student.id);

  await h.relay.drain();

  expect(await statusOf(a.session.id)).toBe("cancelled");
  expect(await statusOf(b.session.id)).toBe("cancelled");
  expect(await statusOf(past.session.id)).toBe("booked");
  expect(await statusOf(others.session.id)).toBe("booked");
  const mine = await h.api<{ id: string; status: string }[]>("GET", "/sessions", student);
  expect(mine.body.filter((s) => s.status === "cancelled")).toHaveLength(2);
  const slots = await h.api<{ blockId: string }[]>(
    "GET",
    `/coaches/${a.coach.id}/slots?week=2026-12-05`,
    student,
  );
  expect(slots.body.map((slot) => slot.blockId)).toEqual([a.block.id]);
});

test("The 24 hour rule does not apply to a system cancel", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-01T14:00:00Z"); // 2 hours ahead
  await suspend(student.id);

  await h.relay.drain();

  expect(await statusOf(session.id)).toBe("cancelled");
});

test("Each cancelled session is announced", async () => {
  const student = await h.student();
  const a = await booked(student, "2026-12-05T15:00:00Z");
  const b = await booked(student, "2026-12-06T15:00:00Z");
  await suspend(student.id);

  await h.relay.drain();

  const announced = await events("SessionCancelled");
  expect(announced.map((event) => event.payload)).toEqual(
    expect.arrayContaining([
      {
        sessionId: a.session.id,
        studentId: student.id,
        coachId: a.coach.id,
        startsAt: "2026-12-05T15:00:00.000Z",
        reason: "student_unavailable",
      },
      {
        sessionId: b.session.id,
        studentId: student.id,
        coachId: b.coach.id,
        startsAt: "2026-12-06T15:00:00.000Z",
        reason: "student_unavailable",
      },
    ]),
  );
  expect(announced).toHaveLength(2);
});

test("Reactivation does not restore sessions", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-05T15:00:00Z");
  await suspend(student.id);
  await h.relay.drain();

  const reactivate = await h.api(
    "POST",
    `/enrollment/students/${student.id}/reactivate`,
    await staff(),
  );

  expect(reactivate.status).toBe(200);
  expect(await statusOf(session.id)).toBe("cancelled");
});

test("Redelivery changes nothing", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-05T15:00:00Z");
  await suspend(student.id);
  await h.relay.drain();
  await h.prisma.outboxEvent.updateMany({
    where: { type: "StudentSuspended" },
    data: { processedAt: null },
  });

  await h.relay.drain();

  expect(await statusOf(session.id)).toBe("cancelled");
  expect(await events("SessionCancelled")).toHaveLength(1);
});

test("Booking and suspension at the same moment", async () => {
  const student = await h.student();
  const coach = await h.user("coach");
  const block = await h.block(coach.id, "2026-12-05T15:00:00Z");

  await Promise.all([
    h.api("POST", "/sessions", student, { blockId: block.id }),
    suspend(student.id),
  ]);
  await h.relay.drain();

  const upcoming = await h.prisma.schedulingSession.count({
    where: { studentId: student.id, status: "booked" },
  });
  expect(upcoming).toBe(0);
});

test("A student reactivated before delivery keeps their sessions", async () => {
  const student = await h.student();
  const { session } = await booked(student, "2026-12-05T15:00:00Z");
  await suspend(student.id);
  await h.api("POST", `/enrollment/students/${student.id}/reactivate`, await staff());

  await h.relay.drain();

  expect(await statusOf(session.id)).toBe("booked");
  expect(await events("SessionCancelled")).toEqual([]);
});
