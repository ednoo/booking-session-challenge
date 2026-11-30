import { z } from "zod";

export const enrollmentStatusSchema = z.enum(["active", "suspended"]);

export type EnrollmentStatus = z.infer<typeof enrollmentStatusSchema>;

export const studentEnrollmentSchema = z.object({
  studentId: z.uuid(),
  status: enrollmentStatusSchema,
});

export type StudentEnrollment = z.infer<typeof studentEnrollmentSchema>;
