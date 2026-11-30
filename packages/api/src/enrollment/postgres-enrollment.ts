import {
  studentEnrollmentSchema,
  type EnrollmentStatus,
  type StudentEnrollment,
} from "@challenge/shared";
import { Inject, Injectable } from "@nestjs/common";
import { PrismaClient } from "../prisma.ts";
import { EnrollmentPort } from "./enrollment.port.ts";

@Injectable()
export class PostgresEnrollment extends EnrollmentPort {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {
    super();
  }

  async statusOf(studentId: string): Promise<EnrollmentStatus | null> {
    if (!isUuid(studentId)) return null;
    const row = await this.prisma.enrollmentStudent.findUnique({ where: { studentId } });
    return row === null ? null : toEnrollment(row).status;
  }

  async list(): Promise<StudentEnrollment[]> {
    const rows = await this.prisma.enrollmentStudent.findMany({ orderBy: { studentId: "asc" } });
    return rows.map(toEnrollment);
  }

  suspend(studentId: string): Promise<StudentEnrollment | null> {
    return this.setStatus(studentId, "suspended");
  }

  reactivate(studentId: string): Promise<StudentEnrollment | null> {
    return this.setStatus(studentId, "active");
  }

  /** One statement, so concurrent calls cannot interleave and repeating a call is a no-op. */
  private async setStatus(
    studentId: string,
    status: EnrollmentStatus,
  ): Promise<StudentEnrollment | null> {
    if (!isUuid(studentId)) return null;
    const rows = await this.prisma.$queryRaw<{ student_id: string; status: string }[]>`
      UPDATE enrollment_students SET status = ${status}, updated_at = now()
      WHERE student_id = ${studentId}::uuid
      RETURNING student_id, status`;
    const row = rows[0];
    return row === undefined
      ? null
      : toEnrollment({ studentId: row.student_id, status: row.status });
  }
}

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Postgres rejects a malformed uuid with an error; an id that cannot exist is just not enrolled. */
function isUuid(value: string): boolean {
  return UUID_SHAPE.test(value);
}

function toEnrollment(row: { studentId: string; status: string }): StudentEnrollment {
  return studentEnrollmentSchema.parse({ studentId: row.studentId, status: row.status });
}
