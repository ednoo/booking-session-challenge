-- CreateTable
CREATE TABLE "notifications_messages" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "session_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMPTZ(6),

    CONSTRAINT "notifications_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notifications_messages_kind_check"
      CHECK ("kind" IN ('session_booked', 'session_cancelled'))
);

-- One message per event and recipient: redelivery cannot duplicate.
CREATE UNIQUE INDEX "notifications_messages_event_recipient" ON "notifications_messages"("event_id", "recipient_id");

-- A user's inbox, newest first.
CREATE INDEX "notifications_messages_inbox" ON "notifications_messages"("recipient_id", "created_at" DESC, "id" DESC);
