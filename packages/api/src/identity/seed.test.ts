import { userSchema } from "@challenge/shared";
import { afterAll, beforeEach, expect, test } from "vitest";
import { seedUsers } from "../../prisma/seed.ts";
import { createPrismaClient } from "../prisma.ts";

const prisma = createPrismaClient();

beforeEach(async () => {
  await prisma.identityUser.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

test("seed covers every role and the three time zones", async () => {
  await seedUsers(prisma);
  const users = (await prisma.identityUser.findMany()).map((row) =>
    userSchema.parse({ id: row.id, name: row.name, role: row.role, timeZone: row.timeZone }),
  );

  expect(new Set(users.map((user) => user.role))).toEqual(
    new Set(["student", "coach", "enrollment", "admin"]),
  );
  const studentZones = users.filter((user) => user.role === "student").map((user) => user.timeZone);
  expect(studentZones).toEqual(
    expect.arrayContaining(["America/Toronto", "America/Vancouver", "Europe/Paris"]),
  );
});

test("seeding twice leaves the same users", async () => {
  await seedUsers(prisma);
  const first = await prisma.identityUser.findMany({ orderBy: { id: "asc" } });
  await seedUsers(prisma);
  const second = await prisma.identityUser.findMany({ orderBy: { id: "asc" } });
  expect(second).toEqual(first);
});

test("the database refuses a role outside the four", async () => {
  await expect(
    prisma.identityUser.create({ data: { name: "x", role: "owner", timeZone: "UTC" } }),
  ).rejects.toThrow(/identity_users_role_check/);
});
