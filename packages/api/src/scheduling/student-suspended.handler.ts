import { Injectable, type OnModuleInit } from "@nestjs/common";
import { EnrollmentPort } from "../enrollment/enrollment.port.ts";
import { OutboxRelay, type OutboxEvent } from "../outbox/outbox.relay.ts";
import { OutboxService, type Tx } from "../outbox/outbox.service.ts";
import { Clock } from "./clock.ts";

/**
 * Cancels a suspended student's upcoming sessions. Takes the same per-student lock as booking, so a
 * booking in flight either commits first (and is cancelled here) or runs after and sees `suspended`.
 * Only booked rows change, so handling an event twice records nothing the second time. A student
 * reactivated before the event arrives keeps their sessions: status is read inside the lock.
 */
@Injectable()
export class StudentSuspendedHandler implements OnModuleInit {
  constructor(
    private readonly relay: OutboxRelay,
    private readonly outbox: OutboxService,
    private readonly clock: Clock,
    private readonly enrollment: EnrollmentPort,
  ) {}

  onModuleInit(): void {
    this.relay.subscribe("StudentSuspended", (event, tx) => this.handle(event, tx));
  }

  private async handle(event: OutboxEvent, tx: Tx): Promise<void> {
    const { studentId } = event.payload as { studentId: string };
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`student:${studentId}`}))`;
    if ((await this.enrollment.statusOf(studentId)) !== "suspended") return;
    const now = this.clock.now();
    const cancelled = await tx.$queryRaw<{ id: string; coach_id: string; starts_at: Date }[]>`
      UPDATE scheduling_sessions
      SET status = 'cancelled', cancelled_at = ${now}, cancel_reason = 'student_unavailable'
      WHERE student_id = ${studentId}::uuid AND status = 'booked' AND starts_at > ${now}
      RETURNING id, coach_id, starts_at`;
    for (const row of cancelled) {
      await this.outbox.add(tx, "SessionCancelled", {
        sessionId: row.id,
        studentId,
        coachId: row.coach_id,
        startsAt: row.starts_at.toISOString(),
        reason: "student_unavailable",
      });
    }
  }
}
