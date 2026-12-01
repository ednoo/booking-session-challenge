import { z } from "zod";

export const notificationKindSchema = z.enum(["session_booked", "session_cancelled"]);

/** One in-app message. The web app words it and shows `startsAt` in the viewer's zone. */
export const notificationSchema = z.object({
  id: z.uuid(),
  kind: notificationKindSchema,
  sessionId: z.uuid(),
  startsAt: z.iso.datetime(),
  reason: z.enum(["student_cancelled", "student_unavailable"]).nullable(),
  createdAt: z.iso.datetime(),
  read: z.boolean(),
});

export type Notification = z.infer<typeof notificationSchema>;
