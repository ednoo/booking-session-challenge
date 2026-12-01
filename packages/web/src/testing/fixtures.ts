import type { User } from "@challenge/shared";

/** Seed-like users. Ids are valid v4 UUIDs because the client parses with the shared contracts. */
export const alex: User = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Alex Student",
  role: "student",
  timeZone: "America/Toronto",
};
export const chloe: User = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Chloé Student",
  role: "student",
  timeZone: "Europe/Paris",
};
export const dana: User = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Dana Coach",
  role: "coach",
  timeZone: "America/Vancouver",
};
export const eli: User = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Eli Enrollment",
  role: "enrollment",
  timeZone: "America/Toronto",
};

export const uuid = (n: number): string =>
  `aaaaaaaa-aaaa-4aaa-8aaa-${n.toString().padStart(12, "0")}`;
