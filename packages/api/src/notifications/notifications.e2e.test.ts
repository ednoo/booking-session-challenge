import type { Notification } from "@challenge/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startHarness, type Harness } from "../scheduling/harness.ts";
import type { NotificationChannel, NotificationMessage } from "./channel.ts";
import { NotificationsService } from "./notifications.service.ts";

let h: Harness;
beforeAll(async () => (h = await startHarness()));
beforeEach(() => h.reset());
afterAll(() => h.close());

type User = Awaited<ReturnType<Harness["user"]>>;

const inbox = (user: User) => h.api<Notification[]>("GET", "/notifications", user);
const messages = () => h.prisma.notificationsMessage.findMany();

/** A student books a slot of a fresh coach through the API, and the relay delivers the event. */
async function bookThroughApi(startsAt = "2026-12-03T12:00:00Z") {
  const student = await h.student();
  const coach = await h.user("coach");
  const block = await h.block(coach.id, startsAt);
  const booking = await h.api("POST", "/sessions", student, { blockId: block.id });
  await h.relay.drain();
  return { student, coach, sessionId: booking.body.id };
}

test("Booking notifies student and coach", async () => {
  const { student, coach, sessionId } = await bookThroughApi();

  for (const user of [student, coach]) {
    const { body } = await inbox(user);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({
      kind: "session_booked",
      sessionId,
      startsAt: "2026-12-03T12:00:00.000Z",
      reason: null,
      read: false,
    });
  }
});

test("Cancelling notifies student and coach", async () => {
  const { student, coach, sessionId } = await bookThroughApi();

  await h.api("POST", `/sessions/${sessionId}/cancel`, student);
  await h.relay.drain();

  for (const user of [student, coach]) {
    const cancelled = (await inbox(user)).body.filter((m) => m.kind === "session_cancelled");
    expect(cancelled).toHaveLength(1);
    expect(cancelled[0]).toMatchObject({ sessionId, reason: "student_cancelled" });
  }
});

test("Suspension cancellation notifies student and coach", async () => {
  const { student, coach, sessionId } = await bookThroughApi();

  await h.api("POST", `/enrollment/students/${student.id}/suspend`, await h.user("enrollment"));
  await h.relay.drain(); // delivers StudentSuspended, which records SessionCancelled
  await h.relay.drain();

  for (const user of [student, coach]) {
    const cancelled = (await inbox(user)).body.filter((m) => m.kind === "session_cancelled");
    expect(cancelled).toHaveLength(1);
    expect(cancelled[0]).toMatchObject({ sessionId, reason: "student_unavailable" });
  }
});

test("Redelivery creates no second message", async () => {
  await bookThroughApi();
  await h.prisma.outboxEvent.updateMany({ data: { processedAt: null } });

  await h.relay.drain();

  expect(await messages()).toHaveLength(2);
});

test("Every registered channel receives the message", async () => {
  const received: NotificationMessage[] = [];
  const channel: NotificationChannel = {
    deliver: (_tx, message) => {
      received.push(message);
      return Promise.resolve();
    },
  };
  h.get(NotificationsService).addChannel(channel);

  const { student, coach } = await bookThroughApi();

  expect(received.map((m) => m.recipientId).sort()).toEqual([student.id, coach.id].sort());
  expect(received.every((m) => m.kind === "session_booked")).toBe(true);
});

test("List own messages newest first", async () => {
  const user = await h.user("coach");
  const other = await h.user("coach");
  const row = (recipientId: string, createdAt: string) => ({
    eventId: crypto.randomUUID(),
    recipientId,
    kind: "session_booked",
    sessionId: crypto.randomUUID(),
    startsAt: new Date("2026-12-03T12:00:00Z"),
    createdAt: new Date(createdAt),
  });
  const older = row(user.id, "2026-12-01T10:00:00Z");
  const newer = row(user.id, "2026-12-01T11:00:00Z");
  await h.prisma.notificationsMessage.createMany({
    data: [older, newer, row(other.id, "2026-12-01T12:00:00Z")],
  });

  const { status, body } = await inbox(user);

  expect(status).toBe(200);
  expect(body.map((m) => m.sessionId)).toEqual([newer.sessionId, older.sessionId]);
  expect(body.every((m) => !m.read)).toBe(true);
});

test("Mark a message read", async () => {
  const { student } = await bookThroughApi();
  const [message] = (await inbox(student)).body;

  const first = await h.api<Notification>("POST", `/notifications/${message?.id}/read`, student);
  const again = await h.api<Notification>("POST", `/notifications/${message?.id}/read`, student);

  expect(first.status).toBe(200);
  expect(first.body.read).toBe(true);
  expect(again.body.read).toBe(true);
  expect((await inbox(student)).body[0]?.read).toBe(true);
});

test("Another user's message is not found", async () => {
  const { coach } = await bookThroughApi();
  const [message] = (await inbox(coach)).body;
  const stranger = await h.user("student");

  const { status } = await h.api("POST", `/notifications/${message?.id}/read`, stranger);

  expect(status).toBe(404);
  expect((await inbox(coach)).body[0]?.read).toBe(false);
});

test("A suspended student still reads messages", async () => {
  const { student } = await bookThroughApi();
  await h.api("POST", `/enrollment/students/${student.id}/suspend`, await h.user("enrollment"));

  const { status, body } = await inbox(student);

  expect(status).toBe(200);
  expect(body.length).toBeGreaterThan(0);
});
