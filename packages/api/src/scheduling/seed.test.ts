import { afterAll, beforeEach, expect, test } from "vitest";
import { seedBlocks, seedData } from "../../prisma/seed.ts";
import { createPrismaClient } from "../prisma.ts";

const prisma = createPrismaClient();

beforeEach(async () => {
  await prisma.schedulingSession.deleteMany();
  await prisma.schedulingBlock.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

test("Seed gives every coach open blocks, not doubled by a second run", async () => {
  const now = new Date("2026-12-01T12:00:00Z");
  await seedBlocks(prisma, now);
  const first = await prisma.schedulingBlock.findMany({ orderBy: { id: "asc" } });
  await seedBlocks(prisma, now);
  const second = await prisma.schedulingBlock.findMany({ orderBy: { id: "asc" } });

  expect(second.map((b) => b.id)).toEqual(first.map((b) => b.id));
  for (const coach of seedData.filter((user) => user.role === "coach")) {
    const mine = second.filter((b) => b.coachId === coach.id);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((b) => b.startsAt > now)).toBe(true);
  }
});
