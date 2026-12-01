import { Injectable } from "@nestjs/common";
import type { Tx } from "../outbox/outbox.service.ts";
import type { NotificationChannel, NotificationMessage } from "./channel.ts";

/** Stores the message for the inbox. The unique (event, recipient) pair makes redelivery a no-op. */
@Injectable()
export class InAppChannel implements NotificationChannel {
  async deliver(tx: Tx, message: NotificationMessage): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO notifications_messages (id, event_id, recipient_id, kind, session_id, starts_at, reason)
      VALUES (gen_random_uuid(), ${message.eventId}::uuid, ${message.recipientId}::uuid, ${message.kind},
              ${message.sessionId}::uuid, ${message.startsAt}, ${message.reason})
      ON CONFLICT (event_id, recipient_id) DO NOTHING`;
  }
}
