import { afterAll, beforeEach, expect, test } from "vitest";
import { seedData, seedEnrollment } from "../../prisma/seed.ts";
import { createPrismaClient } from "../prisma.ts";

const prisma = createPrismaClient();

beforeEach(async () => {
  await prisma.enrollmentStudent.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const studentIds = seedData.filter((user) => user.role === "student").map((user) => user.id);

test("seed enrolls every demo student as active", async () => {
  await seedEnrollment(prisma);
  const rows = await prisma.enrollmentStudent.findMany();

  expect(rows.map((row) => row.studentId).sort()).toEqual([...studentIds].sort());
  expect(rows.every((row) => row.status === "active")).toBe(true);
});

test("re-seeding restores a suspended student", async () => {
  await seedEnrollment(prisma);
  await prisma.enrollmentStudent.update({
    where: { studentId: studentIds[0] ?? "" },
    data: { status: "suspended" },
  });
  await seedEnrollment(prisma);

  const rows = await prisma.enrollmentStudent.findMany();
  expect(rows.every((row) => row.status === "active")).toBe(true);
});
