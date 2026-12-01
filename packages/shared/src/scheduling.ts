import { z } from "zod";

/** A coach's availability block. Instants are UTC ISO strings. */
export const blockSchema = z.object({
  id: z.uuid(),
  coachId: z.uuid(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  booked: z.boolean(),
});

export type Block = z.infer<typeof blockSchema>;

/** Wall time in the coach's own zone (no offset) and a length of 30 or 60 minutes. */
export const publishBlockRequestSchema = z.object({
  localStart: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  minutes: z.union([z.literal(30), z.literal(60)]),
});

export type PublishBlockRequest = z.infer<typeof publishBlockRequestSchema>;

/** An open slot a student can book. `held` is true while another student holds it. */
export const slotSchema = z.object({
  blockId: z.uuid(),
  coachId: z.uuid(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  held: z.boolean(),
});

export type Slot = z.infer<typeof slotSchema>;

export const sessionStatusSchema = z.enum(["booked", "cancelled"]);

export const sessionSchema = z.object({
  id: z.uuid(),
  blockId: z.uuid(),
  coachId: z.uuid(),
  studentId: z.uuid(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: sessionStatusSchema,
});

export type Session = z.infer<typeof sessionSchema>;

/** Query of the slot list: any date inside the wanted week, in the viewer's zone. */
export const slotsQuerySchema = z.object({ week: z.iso.date() });

export const bookRequestSchema = z.object({ blockId: z.uuid() });

export const holdRequestSchema = z.object({ blockId: z.uuid() });
