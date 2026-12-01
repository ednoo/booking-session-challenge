-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- The relay only ever reads unprocessed rows, oldest first.
CREATE INDEX "outbox_events_unprocessed" ON "outbox_events"("created_at", "id")
  WHERE "processed_at" IS NULL;

-- AlterTable
ALTER TABLE "scheduling_sessions" ADD COLUMN "cancel_reason" TEXT;
ALTER TABLE "scheduling_sessions" ADD CONSTRAINT "scheduling_sessions_cancel_reason_check"
  CHECK ("cancel_reason" IS NULL OR "cancel_reason" IN ('student_unavailable'));
