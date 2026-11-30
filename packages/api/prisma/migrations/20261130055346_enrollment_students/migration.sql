-- CreateTable
CREATE TABLE "enrollment_students" (
    "student_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_students_pkey" PRIMARY KEY ("student_id"),
    CONSTRAINT "enrollment_students_status_check" CHECK ("status" IN ('active', 'suspended'))
);
