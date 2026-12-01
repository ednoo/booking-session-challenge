import type { Notification } from "@challenge/shared";
import { Inject, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import { OutboxRelay, type OutboxEvent } from "../outbox/outbox.relay.ts";
import type { Tx } from "../outbox/outbox.service.ts";
import { PrismaClient } from "../prisma.ts";
import type { NotificationChannel, NotificationMessage } from "./channel.ts";
import { InAppChannel } from "./in-app.channel.ts";

/** The inbox shows the latest messages only; paging is a next step. */
const INBOX_LIMIT = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SessionEventPayload {
  sessionId: string;
  studentId: string;
  coachId: string;
  startsAt: string;
  reason?: string;
}

/** Turns session events into one message per participant and hands each to every channel. */
@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly channels: NotificationChannel[];

  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    private readonly relay: OutboxRelay,
    inApp: InAppChannel,
  ) {
    this.channels = [inApp];
  }

  /** Where SMS or email plug in later. */
  addChannel(channel: NotificationChannel): void {
    this.channels.push(channel);
  }

  onModuleInit(): void {
    this.relay.subscribe("SessionBooked", (event, tx) => this.handle("session_booked", event, tx));
    this.relay.subscribe("SessionCancelled", (event, tx) =>
      this.handle("session_cancelled", event, tx),
    );
  }

  private async handle(
    kind: NotificationMessage["kind"],
    event: OutboxEvent,
    tx: Tx,
  ): Promise<void> {
    const payload = event.payload as SessionEventPayload;
    for (const recipientId of [payload.studentId, payload.coachId]) {
      const message: NotificationMessage = {
        eventId: event.id,
        recipientId,
        kind,
        sessionId: payload.sessionId,
        startsAt: new Date(payload.startsAt),
        reason: payload.reason ?? null,
      };
      for (const channel of this.channels) await channel.deliver(tx, message);
    }
  }

  async list(userId: string): Promise<Notification[]> {
    const rows = await this.prisma.notificationsMessage.findMany({
      where: { recipientId: userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: INBOX_LIMIT,
    });
    return rows.map(toNotification);
  }

  /** Another user's message reads as 404, like unknown, so ids do not leak. */
  async markRead(userId: string, messageId: string): Promise<Notification> {
    if (!UUID.test(messageId)) throw new NotFoundException();
    const id = messageId;
    const found = await this.prisma.notificationsMessage.findFirst({
      where: { id, recipientId: userId },
    });
    if (found === null) throw new NotFoundException();
    if (found.readAt !== null) return toNotification(found);
    const updated = await this.prisma.notificationsMessage.update({
      where: { id },
      data: { readAt: new Date() },
    });
    return toNotification(updated);
  }
}

function toNotification(row: {
  id: string;
  kind: string;
  sessionId: string;
  startsAt: Date;
  reason: string | null;
  createdAt: Date;
  readAt: Date | null;
}): Notification {
  return {
    id: row.id,
    kind: row.kind === "session_booked" ? "session_booked" : "session_cancelled",
    sessionId: row.sessionId,
    startsAt: row.startsAt.toISOString(),
    reason:
      row.reason === "student_cancelled" || row.reason === "student_unavailable"
        ? row.reason
        : null,
    createdAt: row.createdAt.toISOString(),
    read: row.readAt !== null,
  };
}
