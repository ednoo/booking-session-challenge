import { ApiError } from "../api.ts";

/** One sentence per error code the scheduling API can answer; the rules themselves live in the API. */
const MESSAGES: Record<string, string> = {
  SlotHeld: "Another student is holding that slot for a moment. Try again shortly.",
  SlotTaken: "That slot was just taken. Pick another.",
  UpcomingLimitReached: "You can hold 3 upcoming sessions at most. Cancel one to book another.",
  StudentBusy: "You already have a session at that time.",
  SlotInThePast: "That slot has already started.",
  StudentNotActive: "Your access is suspended, so you cannot book.",
  CancellationTooLate: "Sessions can only be cancelled up to 24 hours before they start.",
  BlockOverlaps: "That overlaps one of your availability blocks.",
  BlockHasSession: "A student booked that block, so it cannot be removed.",
  BlockInThePast: "Pick a time in the future.",
  InvalidLocalTime: "That local time does not exist (the clocks change then).",
  InvalidRequest: "Check the values and try again.",
};

export function messageFor(error: unknown): string {
  const known = error instanceof ApiError && error.code !== null ? MESSAGES[error.code] : undefined;
  return known ?? "Something went wrong. Try again.";
}
