import { z } from "zod";

export const roleSchema = z.enum(["student", "coach", "enrollment", "admin"]);

export type Role = z.infer<typeof roleSchema>;

// Canonical IANA names only: exact case, no offsets like "+05:00", no legacy aliases like "EST5EDT".
// `Intl.DateTimeFormat` alone is too lenient, so check against the runtime's own list.
const ianaTimeZones = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"]);

function isIanaTimeZone(value: string): boolean {
  return ianaTimeZones.has(value);
}

export const userSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  role: roleSchema,
  timeZone: z.string().refine(isIanaTimeZone, "not an IANA time zone"),
});

export type User = z.infer<typeof userSchema>;

export const loginRequestSchema = z.object({ userId: z.uuid() });

/** What `POST /login` answers: a signed token and the user it identifies. */
export const loginResponseSchema = z.object({ token: z.string(), user: userSchema });
