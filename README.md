# Coaching Session Booking

Take-home: coaches publish availability, students book and cancel sessions, the enrollment team
suspends and reactivates students, in-app notifications. TypeScript (strict) on API and web.

Status: API (identity, enrollment, scheduling, outbox, notifications, slot holds) and web app are
built.

## Run, test, check

Everything runs in Docker Compose. Node and pnpm are not needed on the host, only Docker.

| What                | Command                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Start the stack     | `docker compose up -d` (first start installs dependencies)                                                                                             |
| Prepare demo data   | `docker compose exec api pnpm --filter @challenge/api exec prisma migrate deploy`, then `docker compose exec api pnpm --filter @challenge/api db:seed` |
| Run the tests       | `docker compose exec api pnpm test`                                                                                                                    |
| Run every gate      | `./scripts/check.sh`                                                                                                                                   |
| Stop the stack      | `docker compose down`                                                                                                                                  |
| Wipe all local data | `docker compose down -v`                                                                                                                               |

`pnpm check` (what `check.sh` runs) is: `tsc --strict` with `noUncheckedIndexedAccess`, ESLint
(including `no-floating-promises`), Prettier, then the tests.

Open http://127.0.0.1:5174 and pick a user: students book and cancel, coaches publish blocks,
enrollment (or admin) suspends and reactivates students. Tests migrate their own database; the
development database needs the two commands above once, and `db:seed` again to reset the demo data.

## Services and ports

All published on `127.0.0.1` only. Ports avoid common clashes (3000, 5432, 6379).

| Service | What                 | Host address          |
| ------- | -------------------- | --------------------- |
| `web`   | Vite + React         | http://127.0.0.1:5174 |
| `api`   | NestJS (`/health`)   | http://127.0.0.1:3100 |
| `db`    | Postgres 18          | `127.0.0.1:5433`      |
| `redis` | Redis 8 (slot holds) | `127.0.0.1:6380`      |

## Environments

`NODE_ENV` selects `development` or `test`, each with its own `.env.<name>` file.

|             | Postgres database | Redis database |
| ----------- | ----------------- | -------------- |
| development | `challenge_dev`   | `/0`           |
| test        | `challenge_test`  | `/1`           |

`pnpm test` creates and migrates `challenge_test` first. The test run refuses to start unless
`DATABASE_URL` names a database ending in `_test` and `REDIS_URL` selects `/1`, so a test can never
touch development data.

## Layout

```
packages/api     NestJS API, Prisma schema, test-environment guard
packages/web     Vite + React app
packages/shared  zod contracts used by both
openspec/        specs and change proposals (the plan, the decisions, the rejected options)
```

## Web app

`packages/web`: React 19, Vite, TanStack Query, Tailwind CSS 4, Testing Library with jsdom.

```
src/api.ts            every API call; parses each response with the shared zod contract
src/time.ts           UTC instant to the viewer's zone (Intl), week arithmetic
src/auth/             picker login, signed-in session context, sign-out on any 401
src/scheduling/       student (slots, book, sessions, cancel, suspended banner) and coach screens
src/notifications/    inbox for every role
src/enrollment/       student list with suspend and reactivate
```

A feature folder imports only `api.ts`, `time.ts`, `auth/` and the shared contracts, never another
feature, like the API modules. The role of the signed-in user picks the screens.

- TanStack Query holds server state (one key per resource; a mutation invalidates what it changes;
  a refused booking refetches the slots). Rejected: effects plus local state per screen (hand-rolled
  loading and stale state), Redux or Zustand (nothing is global except the signed-in user).
- No router: the role picks the screens and no URL needs restoring. Cost: no deep links, and the
  back button leaves the app. Rejected: React Router and a protected route (a dependency and a
  layer for four screens).
- Tailwind CSS 4 through `@tailwindcss/vite`, utility classes only, no component library. Visual
  design is out of scope in the brief.
- Times are formatted with `Intl.DateTimeFormat` in the zone from `GET /me`, never the browser's.
  Coaches type a wall time in their own zone; the API converts it.
- The suspended banner reads `GET /enrollment/students/me`, so it shows before a booking is refused;
  the API still refuses the booking.
- Request parsing happens in the controllers (shared zod schemas), the services take typed input.
- Tests are component tests against an injected fake `fetch` whose answers are parsed with the real
  contracts. They check states, messages for error codes and refetching; business rules (24 hours,
  cap, double booking) are tested once, in the API. A manual run in a browser against the real API
  covered each role (student, coach, enrollment); it found the dev database needed migrating and
  seeding, now in the run table.
- Not built, for time: routing and deep links, live updates beyond the 10 s slot refresh, pagination, accessibility
  audit, a coach view of their booked sessions, end-to-end browser tests.

## Assumptions and decisions so far

- Node 26 LTS. Prisma 7.10.1 and NestJS 12 were smoke-tested on it. Prisma's installer warns that
  it lists Node 20.19, 22.12 and 24 as supported and not 26; it works, and the fallback is `node:24`.
- TypeScript is pinned to 6.0.3: typescript-eslint does not support 7 yet.
- `.env.development` and `.env.test` are committed on purpose. They hold local-only credentials for
  the Compose database, nothing else.
- One Postgres schema with module-prefixed tables and no cross-module foreign keys, so a module
  (Enrollment moves to another system next year) can be lifted out.
- The API allows cross-origin calls from the web app's published port only.
- Login is a current-user picker: `GET /users` is public and `POST /login { userId }` returns a
  signed bearer token (HMAC-SHA256, 8 hour expiry, no revocation). No passwords, so anyone can act
  as anyone; the token only stops edits. Set a real `AUTH_SECRET` outside local development.
- One role per user (`student`, `coach`, `enrollment`, `admin`). `admin` passes wherever
  `enrollment` is allowed; no other role implies another. Routes opt in with `@Roles(...)`.
- Enrollment owns its own student table (`enrollment_students`, no foreign key to identity) and
  everything else reads it through `EnrollmentPort`; lint blocks imports of its other files. A
  student with no row is not enrolled, which reads as `null`, never `active`, so they cannot book.
  Only seeded demo students are enrolled; registration is out of scope.
- Suspending a student cancels their upcoming booked sessions (reason `student_unavailable`, the
  24 hour rule does not apply) and the slots reopen. Reactivation does not restore them. Past
  sessions are untouched, and a suspended student still sees all their sessions.
- Cross-module reactions go through a Postgres outbox (`outbox_events`) written in the same
  transaction as the change that caused them. A relay polls every 500 ms and delivers one event per
  transaction, at least once, so handlers are idempotent. The cancel handler takes the same
  per-student lock as booking, so a booking racing a suspension ends refused or cancelled. A
  failing handler blocks later events until it succeeds (no retry limit or dead-letter yet).
- Booking records `SessionBooked` and a student's own cancel records `SessionCancelled` (reason
  `student_cancelled`) in the same transaction; a repeat booking or cancel that changes nothing
  records nothing. Notifications consumes both (and the suspension `SessionCancelled`) and writes
  one in-app message for the student and one for the coach per event. Messages store structured
  data (kind, session, start instant, reason), not text, so the web app words them and shows the
  time in the viewer's zone. A unique (event, recipient) pair makes redelivery harmless. Channels
  sit behind a small `NotificationChannel` interface (`NotificationsService.addChannel`); SMS or
  email would be one more channel, with Scheduling untouched. `GET /notifications` lists your own
  messages newest first and `POST /notifications/:id/read` marks one read; someone else's id is 404.
- Scheduling rules live in Postgres, so concurrent requests cannot slip past them: an exclusion
  constraint on a coach's blocks (touching is allowed, overlapping is not), a partial unique index
  (one booked session per block), an exclusion constraint on a student's booked sessions, and a
  per-student advisory lock for the 3-upcoming cap.
- Weeks start on Monday, in the viewer's zone. Blocks are entered as wall time plus the coach's
  zone and stored as UTC. When clocks go back, a time that occurs twice means the earlier one; a
  time skipped when clocks go forward is refused (422). Time-zone maths uses `Temporal` (built into
  Node 26), no library.
- Test expectations use Vancouver and Paris on a July date: Node 26's time-zone data already treats
  Vancouver as permanent daylight time in winter, so a winter offset would depend on the tzdata
  release.
- A student cannot hold two overlapping booked sessions (the brief does not say; back-to-back is
  fine).
- A block that has, or had, any session cannot be deleted, so history stays intact. Delete and
  publish again instead of editing; there is no move endpoint.
- A suspended student may still cancel (the brief only forbids new bookings). Cancelling a session
  that is already cancelled succeeds and changes nothing. Another student's session or block reads
  as 404, not 403, so ids do not leak.
- Invalid request bodies give 422 `InvalidRequest`. Errors look like `{ statusCode, error: "Code" }`.
- Not built, for time: student deactivation, coach deactivation (cancel sessions, remove open
  blocks) and the coach active check in booking. Each is one more outbox event type plus a handler.
- Next steps: SMS and email channels, notification preferences, pagination and mark-all-read, relay dead-letter and retry limit, coach view of sessions, a publishing horizon, reuse of the slot after a cancelled
  session when the coach wants to delete the block.

### Slot holds

- A student holds an open slot for 10 seconds (`POST /holds`, `DELETE /holds`); one hold per student,
  a new hold replaces the old one. Another student's hold gives 409 `SlotHeld` on booking; booking
  without a hold is allowed. Booking releases the holder's hold. The slot list marks other
  students' holds as `held`, and the web app shows them as "Held" and refetches every 10 s. In the
  web app, Book is two steps: it holds the slot, then a confirm panel offers Confirm booking or
  Back (releases the hold). If holds are unavailable (503), the confirm step still works.
- Postgres stays the arbiter: a hold never grants a booking, and confirm always runs the full
  transaction. Redis only gets in the way, never the other way round.
- Redis fails open: calls time out after 200 ms; booking and listing skip the hold check, and a
  hold request answers 503 `HoldsUnavailable`. A Redis restart drops holds (no persistence).
- A hold request checks that the block exists and is not already booked (409 `SlotTaken`);
  suspension, the 3-session cap and coach status are checked at confirm.
- Booking checks the student's enrollment status before opening its transaction, so one booking
  never needs two database connections at once. A suspension landing in that gap is cancelled by
  the `StudentSuspended` handler.
- Next steps: live updates over SSE, circuit breaker and degraded `/health`; the Lua scripts build
  a key outside `KEYS`, so Redis Cluster would need hash tags.

## AI tools used

To be completed before submission: which tools, for what, and what was corrected or rejected.
