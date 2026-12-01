import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Body, type Harness } from "./harness.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

type Student = Awaited<ReturnType<Harness["student"]>>;

// Clock is 2026-12-01 12:00 UTC (Tuesday). Blocks below are placed relative to it.
const book = (student: Student, blockId: string) =>
  h.api("POST", "/sessions", student, { blockId });
const slots = (as: Student, coachId: string, week: string) =>
  h.api<{ blockId: string }[]>("GET", `/coaches/${coachId}/slots?week=${week}`, as);
const coach = () => h.user("coach");

test("Week boundaries follow the viewer's zone", async () => {
  const vancouver = await h.student("active", "America/Vancouver");
  const c = await coach();
  // Sunday evening in Vancouver, Monday morning UTC.
  const block = await h.block(c.id, "2026-12-07T06:00:00Z");

  const nextWeek = await slots(vancouver, c.id, "2026-12-07");
  const thisWeek = await slots(vancouver, c.id, "2026-11-30");

  expect(nextWeek.body).toEqual([]);
  expect(thisWeek.body.map((s) => s.blockId)).toEqual([block.id]);
});

test("A week containing a clock change keeps its blocks", async () => {
  const toronto = await h.student("active", "America/Toronto");
  const c = await coach();
  h.clock.set("2027-03-01T00:00:00Z");
  const monday = await h.block(c.id, "2027-03-08T14:00:00Z"); // 09:00 EST (-5)
  const sunday = await h.block(c.id, "2027-03-14T13:00:00Z"); // 09:00 EDT (-4)

  const { body } = await slots(toronto, c.id, "2027-03-08");

  expect(body.map((s) => s.blockId)).toEqual([monday.id, sunday.id]);
});

test("Booked and past slots are hidden", async () => {
  const student = await h.student();
  const other = await h.student();
  const c = await coach();
  await h.block(c.id, "2026-12-01T11:00:00Z"); // already started
  const booked = await h.block(c.id, "2026-12-02T15:00:00Z");
  const open = await h.block(c.id, "2026-12-03T15:00:00Z");
  await h.session(booked.id, other.id);

  const { body } = await slots(student, c.id, "2026-12-01");

  expect(body.map((s) => s.blockId)).toEqual([open.id]);
});

test("Unknown coach", async () => {
  const student = await h.student();
  const notACoach = await h.student();

  expect((await slots(student, "00000000-0000-4000-8000-00000000dead", "2026-12-01")).status).toBe(
    404,
  );
  expect((await slots(student, notACoach.id, "2026-12-01")).status).toBe(404);
});

test("Student books an open slot", async () => {
  const student = await h.student();
  const c = await coach();
  const block = await h.block(c.id, "2026-12-03T15:00:00Z");

  const { status, body } = await book(student, block.id);

  expect(status).toBe(201);
  expect(body).toMatchObject({
    coachId: c.id,
    studentId: student.id,
    startsAt: "2026-12-03T15:00:00.000Z",
    endsAt: "2026-12-03T16:00:00.000Z",
    status: "booked",
  });
  expect((await slots(student, c.id, "2026-12-01")).body).toEqual([]);
});

test("Booking the same slot again is a no-op", async () => {
  const student = await h.student();
  const c = await coach();
  const block = await h.block(c.id, "2026-12-03T15:00:00Z");
  const first = await book(student, block.id);

  const again = await book(student, block.id);

  expect(again.status).toBe(200);
  expect(again.body.id).toBe(first.body.id);
  expect(await h.prisma.schedulingSession.count()).toBe(1);
});

test("Unknown block", async () => {
  const student = await h.student();

  expect((await book(student, "00000000-0000-4000-8000-00000000dead")).status).toBe(404);
});

test("Started block", async () => {
  const student = await h.student();
  const c = await coach();
  const block = await h.block(c.id, "2026-12-01T11:59:00Z");

  const { status, body } = await book(student, block.id);

  expect(status).toBe(409);
  expect(body.error).toBe("SlotInThePast");
});

test("Coaches cannot book", async () => {
  const c = await coach();
  const block = await h.block(c.id, "2026-12-03T15:00:00Z");

  expect((await h.api("POST", "/sessions", c, { blockId: block.id })).status).toBe(403);
});

test("Concurrent bookings of one slot", async () => {
  const students = await Promise.all([1, 2, 3, 4, 5].map(() => h.student()));
  const c = await coach();
  const block = await h.block(c.id, "2026-12-03T15:00:00Z");

  const results = await Promise.all(students.map((s) => book(s, block.id)));

  expect(results.filter((r) => r.status === 201)).toHaveLength(1);
  const losers = results.filter((r) => r.status === 409);
  expect(losers).toHaveLength(4);
  expect(losers.every((r) => r.body.error === "SlotTaken")).toBe(true);
  expect(await h.prisma.schedulingSession.count({ where: { status: "booked" } })).toBe(1);
});

test("The fourth upcoming session is refused", async () => {
  const student = await h.student();
  const c = await coach();
  for (const day of ["02", "03", "04"]) {
    await h.session((await h.block(c.id, `2026-12-${day}T15:00:00Z`)).id, student.id);
  }
  const fourth = await h.block(c.id, "2026-12-05T15:00:00Z");

  const { status, body } = await book(student, fourth.id);

  expect(status).toBe(409);
  expect(body.error).toBe("UpcomingLimitReached");
});

test("Past sessions do not count", async () => {
  const student = await h.student();
  const c = await coach();
  await h.session((await h.block(c.id, "2026-11-30T15:00:00Z")).id, student.id); // already happened
  await h.session((await h.block(c.id, "2026-12-02T15:00:00Z")).id, student.id);
  await h.session((await h.block(c.id, "2026-12-03T15:00:00Z")).id, student.id);
  await h.session((await h.block(c.id, "2026-12-04T15:00:00Z")).id, student.id);
  await h.prisma.schedulingSession.deleteMany({
    where: { startsAt: new Date("2026-12-04T15:00:00Z") },
  });
  const next = await h.block(c.id, "2026-12-05T15:00:00Z");

  expect((await book(student, next.id)).status).toBe(201);
});

test("Concurrent bookings by one student respect the cap", async () => {
  const student = await h.student();
  const c = await coach();
  const blocks = await Promise.all(
    [2, 3, 4, 5, 6].map((day) => h.block(c.id, `2026-12-0${day}T15:00:00Z`)),
  );

  const results = await Promise.all(blocks.map((b) => book(student, b.id)));

  expect(results.filter((r) => r.status === 201)).toHaveLength(3);
  const refused = results.filter((r) => r.status === 409);
  expect(refused).toHaveLength(2);
  expect(refused.every((r) => r.body.error === "UpcomingLimitReached")).toBe(true);
  expect(await h.prisma.schedulingSession.count({ where: { status: "booked" } })).toBe(3);
});

test("Overlapping sessions with two coaches", async () => {
  const student = await h.student();
  const first = await h.block((await coach()).id, "2026-12-03T15:00:00Z");
  const second = await h.block((await coach()).id, "2026-12-03T15:30:00Z");
  await book(student, first.id);

  const { status, body } = await book(student, second.id);

  expect(status).toBe(409);
  expect(body.error).toBe("StudentBusy");
});

test("Back-to-back sessions are allowed", async () => {
  const student = await h.student();
  const first = await h.block((await coach()).id, "2026-12-03T15:00:00Z");
  const second = await h.block((await coach()).id, "2026-12-03T16:00:00Z", 30);
  await book(student, first.id);

  expect((await book(student, second.id)).status).toBe(201);
});

test("Suspended student cannot book", async () => {
  const student = await h.student("suspended");
  const block = await h.block((await coach()).id, "2026-12-03T15:00:00Z");

  const { status, body } = await book(student, block.id);

  expect(status).toBe(403);
  expect(body.error).toBe("StudentNotActive");
  expect(await h.prisma.schedulingSession.count()).toBe(0);
});

test("Suspended student can still view", async () => {
  const student = await h.student("active");
  const c = await coach();
  const booked = await h.block(c.id, "2026-12-03T15:00:00Z");
  const open = await h.block(c.id, "2026-12-04T15:00:00Z");
  await book(student, booked.id);
  await h.prisma.enrollmentStudent.update({
    where: { studentId: student.id },
    data: { status: "suspended" },
  });

  const mine = await h.api<{ status: string }[]>("GET", "/sessions", student);
  const open_ = await slots(student, c.id, "2026-12-01");

  expect(mine.body.map((s) => s.status)).toEqual(["booked"]);
  expect(open_.body.map((s) => s.blockId)).toEqual([open.id]);
});

test("Reactivated student can book again", async () => {
  const student = await h.student("suspended");
  const block = await h.block((await coach()).id, "2026-12-03T15:00:00Z");
  await h.prisma.enrollmentStudent.update({
    where: { studentId: student.id },
    data: { status: "active" },
  });

  expect((await book(student, block.id)).status).toBe(201);
});

test("Student unknown to enrollment cannot book", async () => {
  const student = await h.student(null);
  const block = await h.block((await coach()).id, "2026-12-03T15:00:00Z");

  const { status, body } = await book(student, block.id);

  expect(status).toBe(403);
  expect(body.error).toBe("StudentNotActive");
});

test("Student sees only their sessions", async () => {
  const mine = await h.student();
  const theirs = await h.student();
  const c = await coach();
  const later = await h.block(c.id, "2026-12-04T15:00:00Z");
  const sooner = await h.block(c.id, "2026-12-03T15:00:00Z");
  const other = await h.block(c.id, "2026-12-05T15:00:00Z");
  await book(mine, later.id);
  await book(mine, sooner.id);
  await book(theirs, other.id);

  const { body } = await h.api<Body[]>("GET", "/sessions", mine);

  expect(body.map((s) => s.startsAt)).toEqual([
    "2026-12-03T15:00:00.000Z",
    "2026-12-04T15:00:00.000Z",
  ]);
});
