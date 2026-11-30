-- CreateTable
CREATE TABLE "identity_users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "time_zone" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identity_users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "identity_users_role_check" CHECK ("role" IN ('student', 'coach', 'enrollment', 'admin'))
);
