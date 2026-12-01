import type { Role } from "@challenge/shared";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Redis } from "ioredis";
import { AppModule } from "../app.module.ts";
import { authSecret, signToken } from "../identity/token.ts";
import { OutboxRelay } from "../outbox/outbox.relay.ts";
import { createPrismaClient } from "../prisma.ts";
import { Clock } from "./clock.ts";
import { DEFAULT_HOLD_TTL_MS, HoldConfig } from "./holds.service.ts";
import { createRedis } from "./redis.ts";

/** A clock the test moves by hand. */
export class TestClock extends Clock {
  constructor(private current: Date) {
    super();
  }
  now(): Date {
    return this.current;
  }
  set(instant: string): void {
    this.current = new Date(instant);
  }
}

/** The fields tests read from a single-object reply; list replies name their own type. */
export interface Body {
  id: string;
  coachId: string;
  startsAt: string;
  endsAt: string;
  status: string;
  error: string;
}

export interface TestUser {
  id: string;
  role: Role;
}

export interface Harness {
  prisma: ReturnType<typeof createPrismaClient>;
  relay: OutboxRelay;
  /** Looks up a provider in the running app. */
  get<T>(token: abstract new (...args: never[]) => T): T;
  clock: TestClock;
  user(role: Role, timeZone?: string): Promise<TestUser>;
  /** A student with an enrollment row (active unless told otherwise). */
  student(status?: "active" | "suspended" | null, timeZone?: string): Promise<TestUser>;
  api<T = Body>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    as: TestUser,
    body?: unknown,
  ): Promise<{ status: number; body: T }>;
  /** Inserts a block straight into the database, for tests that are not about publishing. */
  block(coachId: string, startsAt: string, minutes?: 30 | 60): Promise<{ id: string }>;
  /** Inserts a booked session straight into the database for a block, bypassing the API. */
  session(
    blockId: string,
    studentId: string,
    status?: "booked" | "cancelled",
  ): Promise<{ id: string }>;
  reset(): Promise<void>;
  close(): Promise<void>;
}

/** Real app, real test database, fixed clock (2026-12-01 12:00 UTC unless the test moves it). */
export async function startHarness(options: { redisUrl?: string } = {}): Promise<Harness> {
  const prisma = createPrismaClient();
  const clock = new TestClock(new Date("2026-12-01T12:00:00Z"));
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Clock)
    .useValue(clock);
  // A Redis that cannot be reached, for the tests of losing Redis.
  if (options.redisUrl !== undefined) {
    builder.overrideProvider(Redis).useValue(createRedis(options.redisUrl));
  }
  const moduleRef = await builder.compile();
  const app: INestApplication = moduleRef.createNestApplication();
  await app.listen(0, "127.0.0.1");
  const url = await app.getUrl();

  const harness: Harness = {
    prisma,
    relay: app.get(OutboxRelay),
    get: (token) => app.get(token),
    clock,
    async user(role, timeZone = "America/Toronto") {
      const row = await prisma.identityUser.create({
        data: { name: `A ${role}`, role, timeZone },
      });
      return { id: row.id, role };
    },
    async student(status = "active", timeZone = "America/Toronto") {
      const student = await harness.user("student", timeZone);
      if (status !== null) {
        await prisma.enrollmentStudent.create({ data: { studentId: student.id, status } });
      }
      return student;
    },
    async api(method, path, as, body) {
      const response = await fetch(`${url}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${signToken(as.id, authSecret(), Date.now())}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      return { status: response.status, body: (text === "" ? null : JSON.parse(text)) as never };
    },
    async block(coachId, startsAt, minutes = 60) {
      const start = new Date(startsAt);
      return prisma.schedulingBlock.create({
        data: { coachId, startsAt: start, endsAt: new Date(start.getTime() + minutes * 60_000) },
      });
    },
    async session(blockId, studentId, status = "booked") {
      const block = await prisma.schedulingBlock.findUniqueOrThrow({ where: { id: blockId } });
      return prisma.schedulingSession.create({
        data: {
          blockId,
          coachId: block.coachId,
          studentId,
          startsAt: block.startsAt,
          endsAt: block.endsAt,
          status,
        },
      });
    },
    async reset() {
      await prisma.notificationsMessage.deleteMany();
      await prisma.outboxEvent.deleteMany();
      await prisma.schedulingSession.deleteMany();
      await prisma.schedulingBlock.deleteMany();
      await prisma.enrollmentStudent.deleteMany();
      await prisma.identityUser.deleteMany();
      clock.set("2026-12-01T12:00:00Z");
      app.get(HoldConfig).ttlMs = DEFAULT_HOLD_TTL_MS;
      if (options.redisUrl === undefined) await app.get(Redis).flushdb();
    },
    async close() {
      await app.close();
      await prisma.$disconnect();
    },
  };
  return harness;
}
