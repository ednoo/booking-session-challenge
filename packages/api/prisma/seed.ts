import type { User } from "@challenge/shared";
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
    const students = seedData.filter((user) => user.role === "student").length;
    console.log(`Seeded ${seedData.length} users, ${students} enrollments`);
  } finally {
    await prisma.$disconnect();
  }
}
