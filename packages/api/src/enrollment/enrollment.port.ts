import type { EnrollmentStatus, StudentEnrollment } from "@challenge/shared";

/**
 * The only way other modules read or change enrollment. Enrollment moves to another system, so
 * callers depend on this class (the Nest token), never on an adapter. `null` means not enrolled.
 */
export abstract class EnrollmentPort {
  abstract statusOf(studentId: string): Promise<EnrollmentStatus | null>;
  abstract list(): Promise<StudentEnrollment[]>;
  abstract suspend(studentId: string): Promise<StudentEnrollment | null>;
  abstract reactivate(studentId: string): Promise<StudentEnrollment | null>;
}
