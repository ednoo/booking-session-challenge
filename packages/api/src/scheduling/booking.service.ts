import { bookRequestSchema, type Session, type Slot, type User } from "@challenge/shared";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { EnrollmentPort } from "../enrollment/enrollment.port.ts";
import { UsersRepository } from "../identity/users.repository.ts";
import { PrismaClient } from "../prisma.ts";
import { Clock } from "./clock.ts";
import { fail, parse, pgCode } from "./errors.ts";
import { weekBounds } from "./time-zone.ts";

const UPCOMING_LIMIT = 3;

interface SessionRow {
  id: string;
  blockId: string;
  coachId: string;
  studentId: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
}

export function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    blockId: row.blockId,
    coachId: row.coachId,
    studentId: row.studentId,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status === "cancelled" ? "cancelled" : "booked",
  };
}

@Injectable()
export class BookingService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    private readonly clock: Clock,
    private readonly users: UsersRepository,
    private readonly enrollment: EnrollmentPort,
  ) {}

  async slots(viewer: User, coachId: string, week: unknown): Promise<Slot[]> {
    const date = typeof week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : null;
    if (date === null) throw fail(422, "InvalidRequest");
    const coach = /^[0-9a-f-]{36}$/i.test(coachId) ? await this.users.find(coachId) : null;
    if (coach === null || coach.role !== "coach") throw new NotFoundException();

    let bounds: { from: Date; to: Date };
    try {
      bounds = weekBounds(date, viewer.timeZone);
    } catch {
      throw fail(422, "InvalidRequest");
    }
    const now = this.clock.now();
    const from = bounds.from > now ? bounds.from : now;
    const rows = await this.prisma.schedulingBlock.findMany({
      where: {
        coachId,
        startsAt: { gt: from, lt: bounds.to },
        sessions: { none: { status: "booked" } },
      },
      orderBy: { startsAt: "asc" },
    });
    return rows.map((row) => ({
      blockId: row.id,
      coachId: row.coachId,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
    }));
  }

  async book(student: User, body: unknown): Promise<{ session: Session; created: boolean }> {
    const { blockId } = parse(bookRequestSchema, body);
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Serialises this student's own bookings (cap, idempotency); other students never wait.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`student:${student.id}`}))`;
        if ((await this.enrollment.statusOf(student.id)) !== "active") {
          throw fail(403, "StudentNotActive");
        }
        const block = await tx.schedulingBlock.findUnique({ where: { id: blockId } });
        if (block === null) throw new NotFoundException();
        const now = this.clock.now();
        if (block.startsAt <= now) throw fail(409, "SlotInThePast");

        const existing = await tx.schedulingSession.findFirst({
          where: { blockId, studentId: student.id, status: "booked" },
        });
        if (existing !== null) return { session: toSession(existing), created: false };

        const upcoming = await tx.schedulingSession.count({
          where: { studentId: student.id, status: "booked", startsAt: { gt: now } },
        });
        if (upcoming >= UPCOMING_LIMIT) throw fail(409, "UpcomingLimitReached");

        const row = await tx.schedulingSession.create({
          data: {
            blockId,
            coachId: block.coachId,
            studentId: student.id,
            startsAt: block.startsAt,
            endsAt: block.endsAt,
            status: "booked",
          },
        });
        return { session: toSession(row), created: true };
      });
    } catch (error) {
      const code = pgCode(error);
      if (code === "23505") throw fail(409, "SlotTaken");
      if (code === "23P01") throw fail(409, "StudentBusy");
      throw error;
    }
  }

  async list(student: User): Promise<Session[]> {
    const rows = await this.prisma.schedulingSession.findMany({
      where: { studentId: student.id },
      orderBy: { startsAt: "asc" },
    });
    return rows.map(toSession);
  }
}
