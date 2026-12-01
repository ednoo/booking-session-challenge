CREATE EXTENSION IF NOT EXISTS btree_gist;

-- CreateTable
CREATE TABLE "scheduling_blocks" (
    "id" UUID NOT NULL,
    "coach_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduling_blocks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "scheduling_blocks_length_check"
      CHECK ("ends_at" - "starts_at" IN (interval '30 minutes', interval '60 minutes')),
    -- Half-open ranges: touching blocks are allowed, overlapping ones are not.
    CONSTRAINT "scheduling_blocks_coach_no_overlap"
      EXCLUDE USING gist ("coach_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)
);

-- CreateTable
CREATE TABLE "scheduling_sessions" (
    "id" UUID NOT NULL,
    "block_id" UUID NOT NULL,
    "coach_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMPTZ(6),

    CONSTRAINT "scheduling_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "scheduling_sessions_status_check" CHECK ("status" IN ('booked', 'cancelled')),
    -- A student is never in two places at once (booked sessions only).
    CONSTRAINT "scheduling_sessions_student_no_overlap"
      EXCLUDE USING gist ("student_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)
      WHERE ("status" = 'booked')
);

-- One booked session per block: the database decides who wins a race.
CREATE UNIQUE INDEX "scheduling_sessions_block_booked" ON "scheduling_sessions"("block_id")
  WHERE "status" = 'booked';

CREATE INDEX "scheduling_sessions_student_idx" ON "scheduling_sessions"("student_id");

-- AddForeignKey
ALTER TABLE "scheduling_sessions" ADD CONSTRAINT "scheduling_sessions_block_id_fkey"
  FOREIGN KEY ("block_id") REFERENCES "scheduling_blocks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
