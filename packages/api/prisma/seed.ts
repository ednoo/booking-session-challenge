import { createHash } from "node:crypto";
import type { User } from "@challenge/shared";
import { localToInstant } from "../src/scheduling/time-zone.ts";
import { createPrismaClient, type PrismaClient } from "../src/prisma.ts";

// Fixed ids keep docs, screenshots and manual runs valid across reseeds.
export const seedData: readonly User[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Alex Student",
    role: "student",
    timeZone: "America/Toronto",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Bea Student",
    role: "student",
    timeZone: "America/Vancouver",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Chloé Student",
    role: "student",
    timeZone: "Europe/Paris",
  },
  {
    id: "00000000-0000-4000-8000-000000000011",
    name: "Dana Coach",
    role: "coach",
    timeZone: "America/Toronto",
  },
  {
    id: "00000000-0000-4000-8000-000000000012",
    name: "Émile Coach",
    role: "coach",
    timeZone: "Europe/Paris",
  },
  {
    id: "00000000-0000-4000-8000-000000000021",
    name: "Eli Enrollment",
    role: "enrollment",
    timeZone: "America/Toronto",
  },
  {
    id: "00000000-0000-4000-8000-000000000031",
    name: "Ada Admin",
    role: "admin",
    timeZone: "America/Toronto",
  },
];

/** Idempotent: running it twice leaves the same rows. */
export async function seedUsers(prisma: PrismaClient): Promise<void> {
  for (const user of seedData) {
    const { id, ...fields } = user;
    // `active: true` on update too, so reseeding restores a deactivated demo user.
    await prisma.identityUser.upsert({
      where: { id },
      update: { ...fields, active: true },
      create: user,
    });
  }
}

/** Enrolls every demo student as active; reseeding restores a suspended one. */
export async function seedEnrollment(prisma: PrismaClient): Promise<void> {
  for (const user of seedData) {
    if (user.role !== "student") continue;
    await prisma.enrollmentStudent.upsert({
      where: { studentId: user.id },
      update: { status: "active" },
      create: { studentId: user.id, status: "active" },
    });
  }
}

/** Same coach and start always give the same id, so reseeding never doubles a block. */
function blockId(coachId: string, startsAt: Date): string {
  const hex = createHash("sha1").update(`${coachId}|${startsAt.toISOString()}`).digest("hex");
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Open 60 minute blocks for every coach, weekdays 09:00 to 12:00 in the coach's zone, for the 14
 * days after `now`. Idempotent: ids come from coach and start, and existing rows are skipped.
 */
export async function seedBlocks(prisma: PrismaClient, now: Date = new Date()): Promise<void> {
  const today = Temporal.Instant.fromEpochMilliseconds(now.getTime())
    .toZonedDateTimeISO("UTC")
    .toPlainDate();
  const data = [];
  for (const coach of seedData.filter((user) => user.role === "coach")) {
    for (let offset = 1; offset <= 14; offset++) {
      const day = today.add({ days: offset });
      if (day.dayOfWeek > 5) continue;
      for (const hour of [9, 10, 11]) {
        const startsAt = localToInstant(
          `${day.toString()}T${String(hour).padStart(2, "0")}:00`,
          coach.timeZone,
        );
        data.push({
          id: blockId(coach.id, startsAt),
          coachId: coach.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 60 * 60_000),
        });
      }
    }
  }
  await prisma.schedulingBlock.createMany({ data, skipDuplicates: true });
}

if (import.meta.main) {
  // Same rule as prisma.config.ts: the file for NODE_ENV is optional, the shell wins.
  try {
    process.loadEnvFile(
      new URL(`../../../.env.${process.env["NODE_ENV"] ?? "development"}`, import.meta.url),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const prisma = createPrismaClient();
  try {
    await seedUsers(prisma);
    await seedEnrollment(prisma);
    await seedBlocks(prisma);
    const students = seedData.filter((user) => user.role === "student").length;
    console.log(`Seeded ${seedData.length} users, ${students} enrollments`);
  } finally {
    await prisma.$disconnect();
  }
}
