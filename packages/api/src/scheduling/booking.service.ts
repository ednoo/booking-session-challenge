import { type Session, type Slot, type User } from "@challenge/shared";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { EnrollmentPort } from "../enrollment/enrollment.port.ts";
import { UsersRepository } from "../identity/users.repository.ts";
import { OutboxService } from "../outbox/outbox.service.ts";
import { PrismaClient } from "../prisma.ts";
import { Clock } from "./clock.ts";
import { uuidOrNever } from "./availability.service.ts";
import { fail, pgCode } from "./errors.ts";
import { HoldsService } from "./holds.service.ts";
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
    private readonly outbox: OutboxService,
    private readonly holds: HoldsService,
  ) {}

  async slots(viewer: User, coachId: string, week: string): Promise<Slot[]> {
    const coach = await this.users.find(uuidOrNever(coachId));
    if (coach === null || coach.role !== "coach") throw new NotFoundException();

    let bounds: { from: Date; to: Date };
    try {
      bounds = weekBounds(week, viewer.timeZone);
    } catch {
      throw fail(422, "InvalidRequest");
    }
    const now = this.clock.now();
    const rows = await this.prisma.schedulingBlock.findMany({
      where: {
        coachId,
        startsAt: { gte: bounds.from, lt: bounds.to, gt: now },
        sessions: { none: { status: "booked" } },
      },
      orderBy: { startsAt: "asc" },
    });
    const holders = await this.holds.holders(rows.map((row) => row.id));
    return rows.map((row) => ({
      blockId: row.id,
      coachId: row.coachId,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      held: holders.has(row.id) && holders.get(row.id) !== viewer.id,
    }));
  }

  async book(student: User, blockId: string): Promise<{ session: Session; created: boolean }> {
    // Convenience only: the transaction below still decides. A Redis failure skips this check.
    const holder = (await this.holds.holders([blockId])).get(blockId);
    if (holder !== undefined && holder !== student.id) throw fail(409, "SlotHeld");
    // Outside the transaction on purpose: it uses its own connection, and nesting it would need two
    // per booking and could exhaust the pool. A suspension landing in between is cancelled by the
    // StudentSuspended handler.
    if ((await this.enrollment.statusOf(student.id)) !== "active") {
      throw fail(403, "StudentNotActive");
    }
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        // Serialises this student's own bookings (cap, idempotency); other students never wait.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`student:${student.id}`}))`;
        const block = await tx.schedulingBlock.findUnique({ where: { id: blockId } });
        if (block === null) throw new NotFoundException();
        const now = this.clock.now();
        const existing = await tx.schedulingSession.findFirst({
          where: { blockId, studentId: student.id, status: "booked" },
        });
        if (existing !== null) return { session: toSession(existing), created: false };

        if (block.startsAt <= now) throw fail(409, "SlotInThePast");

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
        await this.outbox.add(tx, "SessionBooked", {
          sessionId: row.id,
          studentId: row.studentId,
          coachId: row.coachId,
          startsAt: row.startsAt.toISOString(),
        });
        return { session: toSession(row), created: true };
      });
      if (result.created) await this.holds.release(student.id, blockId).catch(() => undefined);
      return result;
    } catch (error) {
      const code = pgCode(error);
      if (code === "23505") throw fail(409, "SlotTaken");
      if (code === "23P01") throw fail(409, "StudentBusy");
      throw error;
    }
  }

  /**
   * The 24 hour rule lives only in this UPDATE predicate (inclusive: exactly 24h passes). With no
   * row updated, a read tells not-found or not-owner (404), already cancelled (200) and too late (409).
   */
  async cancel(student: User, sessionId: string): Promise<Session> {
    const id = uuidOrNever(sessionId);
    const now = this.clock.now();
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.$queryRaw<
        {
          id: string;
          block_id: string;
          coach_id: string;
          student_id: string;
          starts_at: Date;
          ends_at: Date;
          status: string;
        }[]
      >`UPDATE scheduling_sessions SET status = 'cancelled', cancelled_at = ${now}
        WHERE id = ${id}::uuid AND student_id = ${student.id}::uuid AND status = 'booked'
          AND starts_at - interval '24 hours' >= ${now}
        RETURNING id, block_id, coach_id, student_id, starts_at, ends_at, status`;
      const changed = updated[0];
      if (changed !== undefined) {
        await this.outbox.add(tx, "SessionCancelled", {
          sessionId: changed.id,
          studentId: changed.student_id,
          coachId: changed.coach_id,
          startsAt: changed.starts_at.toISOString(),
          reason: "student_cancelled",
        });
      }
      return changed;
    });
    if (row !== undefined) {
      return toSession({
        id: row.id,
        blockId: row.block_id,
        coachId: row.coach_id,
        studentId: row.student_id,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        status: row.status,
      });
    }
    const current = await this.prisma.schedulingSession.findFirst({
      where: { id, studentId: student.id },
    });
    if (current === null) throw new NotFoundException();
    if (current.status === "cancelled") return toSession(current);
    throw fail(409, "CancellationTooLate");
  }

  async list(student: User): Promise<Session[]> {
    const rows = await this.prisma.schedulingSession.findMany({
      where: { studentId: student.id },
      orderBy: { startsAt: "asc" },
    });
    return rows.map(toSession);
  }
}
