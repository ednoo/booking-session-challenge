/** Why a wall time cannot become an instant. */
export class InvalidLocalTime extends Error {}

/**
 * Wall time `YYYY-MM-DDTHH:mm` in an IANA zone to a UTC instant. A time that occurs twice (clocks
 * back) is the earlier occurrence; a time that does not exist (clocks forward) throws.
 */
export function localToInstant(localStart: string, timeZone: string): Date {
  let wall: Temporal.PlainDateTime;
  try {
    wall = Temporal.PlainDateTime.from(localStart);
  } catch {
    throw new InvalidLocalTime(localStart);
  }
  const zoned = wall.toZonedDateTime(timeZone, { disambiguation: "compatible" });
  // "compatible" moves a skipped time forward; if the wall time changed, it never existed.
  if (!zoned.toPlainDateTime().equals(wall)) throw new InvalidLocalTime(localStart);
  return new Date(zoned.epochMilliseconds);
}

/** Monday 00:00 of the week containing `date` (`YYYY-MM-DD`) in the zone, and the next Monday 00:00. */
export function weekBounds(date: string, timeZone: string): { from: Date; to: Date } {
  const day = Temporal.PlainDate.from(date);
  const monday = day.subtract({ days: day.dayOfWeek - 1 });
  const from = monday.toZonedDateTime(timeZone);
  // Calendar addition, so a week with a 23 or 25 hour day still ends at local midnight.
  const to = monday.add({ days: 7 }).toZonedDateTime(timeZone);
  return { from: new Date(from.epochMilliseconds), to: new Date(to.epochMilliseconds) };
}
