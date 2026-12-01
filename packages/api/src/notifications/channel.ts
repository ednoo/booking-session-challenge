import type { Tx } from "../outbox/outbox.service.ts";

/** What one recipient is told. Channels turn this into an in-app row, an SMS, an email. */
export interface NotificationMessage {
  eventId: string;
  recipientId: string;
  kind: "session_booked" | "session_cancelled";
  sessionId: string;
  startsAt: Date;
  reason: string | null;
}

/**
 * Delivery runs in the relay's transaction. The same message can arrive twice (an event
 * redelivered), so a channel must make a second `deliver` harmless.
 */
export interface NotificationChannel {
  deliver(tx: Tx, message: NotificationMessage): Promise<void>;
}
