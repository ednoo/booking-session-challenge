import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Harness } from "./harness.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

const publish = (coach: { id: string; role: "coach" }, localStart: string, minutes: number) =>
  h.api("POST", "/blocks", coach, { localStart, minutes });

async function coachIn(timeZone: string) {
  return (await h.user("coach", timeZone)) as { id: string; role: "coach" };
}

test("Toronto coach publishes a block", async () => {
  const coach = await coachIn("America/Toronto");
  const { status, body } = await publish(coach, "2027-01-12T09:00", 60);

  expect(status).toBe(201);
  expect(body).toMatchObject({
    coachId: coach.id,
    startsAt: "2027-01-12T14:00:00.000Z",
    endsAt: "2027-01-12T15:00:00.000Z",
  });
});

test("Vancouver and Paris coaches get their own offsets", async () => {
  const vancouver = await coachIn("America/Vancouver");
  const paris = await coachIn("Europe/Paris");

  expect((await publish(vancouver, "2027-07-13T09:00", 30)).body.startsAt).toBe(
    "2027-07-13T16:00:00.000Z",
  );
  expect((await publish(paris, "2027-07-13T09:00", 30)).body.startsAt).toBe(
    "2027-07-13T07:00:00.000Z",
  );
});

test("Offsets change across daylight saving time", async () => {
  const toronto = await coachIn("America/Toronto");
  const paris = await coachIn("Europe/Paris");
  const starts = async (coach: typeof toronto, day: string) =>
    (await publish(coach, `${day}T09:00`, 60)).body.startsAt;

  expect(await starts(toronto, "2027-03-15")).toBe("2027-03-15T13:00:00.000Z");
  expect(await starts(toronto, "2027-03-29")).toBe("2027-03-29T13:00:00.000Z");
  expect(await starts(paris, "2027-03-15")).toBe("2027-03-15T08:00:00.000Z");
  expect(await starts(paris, "2027-03-29")).toBe("2027-03-29T07:00:00.000Z");
});

test("A local time that does not exist is refused", async () => {
  const coach = await coachIn("America/Toronto");
  const { status, body } = await publish(coach, "2027-03-14T02:30", 60);

  expect(status).toBe(422);
  expect(body.error).toBe("InvalidLocalTime");
  expect(await h.prisma.schedulingBlock.count()).toBe(0);
});

test("A local time that occurs twice means the earlier one", async () => {
  const coach = await coachIn("America/Toronto");
  const { body } = await publish(coach, "2027-11-07T01:30", 60);

  expect(body.startsAt).toBe("2027-11-07T05:30:00.000Z");
});

test("Only 30 or 60 minutes", async () => {
  const coach = await coachIn("America/Toronto");

  expect((await publish(coach, "2027-01-12T09:00", 45)).status).toBe(422);
  expect(await h.prisma.schedulingBlock.count()).toBe(0);
});

test("A block in the past is refused", async () => {
  const coach = await coachIn("America/Toronto");
  h.clock.set("2026-12-01T12:00:00Z");
  // 06:00 Toronto on 2026-12-01 is 11:00 UTC, before the clock.
  const { status, body } = await publish(coach, "2026-12-01T06:00", 60);

  expect(status).toBe(422);
  expect(body.error).toBe("BlockInThePast");
});

test("Other roles cannot publish", async () => {
  const student = await h.student();

  expect(
    (await h.api("POST", "/blocks", student, { localStart: "2027-01-12T09:00", minutes: 60 }))
      .status,
  ).toBe(403);
});

test("Overlapping block is refused", async () => {
  const coach = await coachIn("America/Toronto");
  await publish(coach, "2027-01-12T09:00", 60);
  const { status, body } = await publish(coach, "2027-01-12T09:30", 60);

  expect(status).toBe(409);
  expect(body.error).toBe("BlockOverlaps");
  expect(await h.prisma.schedulingBlock.count()).toBe(1);
});

test("Touching blocks are allowed", async () => {
  const coach = await coachIn("America/Toronto");
  await publish(coach, "2027-01-12T09:00", 60);

  expect((await publish(coach, "2027-01-12T10:00", 30)).status).toBe(201);
  expect((await publish(coach, "2027-01-12T08:30", 30)).status).toBe(201);
});

test("Another coach may use the same time", async () => {
  const first = await coachIn("America/Toronto");
  const second = await coachIn("America/Toronto");
  await publish(first, "2027-01-12T09:00", 60);

  expect((await publish(second, "2027-01-12T09:00", 60)).status).toBe(201);
});

test("Overlapping blocks sent at the same moment give exactly one winner", async () => {
  const coach = await coachIn("America/Toronto");
  const results = await Promise.all(
    ["09:00", "09:15", "09:30", "09:45"].map((time) => publish(coach, `2027-01-12T${time}`, 60)),
  );

  expect(results.filter((r) => r.status === 201)).toHaveLength(1);
  expect(results.filter((r) => r.status === 409)).toHaveLength(3);
  expect(await h.prisma.schedulingBlock.count()).toBe(1);
});

test("Coach lists own blocks", async () => {
  const coach = await coachIn("America/Toronto");
  const other = await coachIn("America/Toronto");
  const student = await h.student();
  const open = await h.block(coach.id, "2027-01-12T14:00:00Z");
  const booked = await h.block(coach.id, "2027-01-12T16:00:00Z");
  await h.block(other.id, "2027-01-12T18:00:00Z");
  await h.session(booked.id, student.id);

  const { body } = await h.api<{ id: string; booked: boolean }[]>("GET", "/blocks", coach);

  expect(body.map((b) => [b.id, b.booked])).toEqual([
    [open.id, false],
    [booked.id, true],
  ]);
});

test("Delete an unbooked block", async () => {
  const coach = await coachIn("America/Toronto");
  const block = await h.block(coach.id, "2027-01-12T14:00:00Z");

  expect((await h.api("DELETE", `/blocks/${block.id}`, coach)).status).toBe(204);
  expect((await h.api("GET", "/blocks", coach)).body).toEqual([]);
  expect((await publish(coach, "2027-01-12T09:00", 60)).status).toBe(201);
});

test("A block with a session cannot be deleted", async () => {
  const coach = await coachIn("America/Toronto");
  const student = await h.student();
  const block = await h.block(coach.id, "2027-01-12T14:00:00Z");
  await h.session(block.id, student.id);

  const { status, body } = await h.api("DELETE", `/blocks/${block.id}`, coach);

  expect(status).toBe(409);
  expect(body.error).toBe("BlockHasSession");
  expect(await h.prisma.schedulingBlock.count()).toBe(1);
  expect(await h.prisma.schedulingSession.count()).toBe(1);
});

test("Another coach's block looks missing", async () => {
  const owner = await coachIn("America/Toronto");
  const other = await coachIn("America/Toronto");
  const block = await h.block(owner.id, "2027-01-12T14:00:00Z");

  expect((await h.api("DELETE", `/blocks/${block.id}`, other)).status).toBe(404);
  expect(await h.prisma.schedulingBlock.count()).toBe(1);
});
