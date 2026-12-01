# Coaching Session Booking

Coaches publish availability, students book and cancel sessions, the enrollment team suspends and
reactivates students, and in-app messages announce changes. TypeScript (strict) on API and web.

## Run, test, check

Only Docker is needed on the host.

| What             | Command                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Start the stack  | `docker compose up -d` (first start installs dependencies)                                                                                             |
| Migrate and seed | `docker compose exec api pnpm --filter @challenge/api exec prisma migrate deploy`, then `docker compose exec api pnpm --filter @challenge/api db:seed` |
| Tests            | `docker compose exec api pnpm test`                                                                                                                    |
| Every gate       | `./scripts/check.sh` (`tsc --strict` + `noUncheckedIndexedAccess`, ESLint with `no-floating-promises`, Prettier, tests)                                |
| Stop / wipe      | `docker compose down` / `docker compose down -v`                                                                                                       |

Open http://127.0.0.1:5174 and pick a user (API on `:3100`, Postgres `:5433`, Redis `:6380`, all on
`127.0.0.1`). `db:seed` creates three students (Toronto, Vancouver, Paris), two coaches with open
blocks for the next 14 days, one enrollment user and one admin; run it again to reset the demo data.

`NODE_ENV` picks `development` or `test` (`.env.<name>`, committed on purpose: local-only
credentials). Tests use `challenge_test` and Redis `/1`, and refuse to start against anything else.

## Structure

```mermaid
flowchart LR
  web["web (React)"] -->|HTTP, shared zod contracts| api
  subgraph api["api (NestJS)"]
    identity
    enrollment
    scheduling
    notifications
    outbox
  end
  scheduling -->|EnrollmentPort| enrollment
  scheduling -->|same transaction| outbox
  enrollment -->|same transaction| outbox
  outbox -->|relay, at least once| scheduling
  outbox -->|relay, at least once| notifications
  scheduling --> pg[(Postgres)]
  scheduling -.->|holds, fail open| redis[(Redis)]
```

```
packages/api     NestJS API, Prisma schema; one module per slice
packages/web     Vite + React app; one folder per feature
packages/shared  zod contracts used by both
openspec/        specs, designs and rejected options (local, not committed)
```

One module per business slice, talking only through exported providers and the outbox, so the
changes the brief names stay local: Enrollment leaving for another system is a swap of
`EnrollmentPort`; SMS or email is one more `NotificationChannel`; neither touches Scheduling. Lint
blocks imports of another module's internals. Request and response shapes are zod schemas in
`shared`, parsed by API controllers and the web client alike. The web feature folders follow the same
rule (they import only `api.ts`, `time.ts`, `auth/` and the contracts).

**Suspending a student** shows how the parts meet: Enrollment never calls Scheduling.

```mermaid
sequenceDiagram
  participant E as Enrollment
  participant O as Outbox
  participant S as Scheduling
  participant N as Notifications
  E->>O: suspend + StudentSuspended (one transaction)
  O->>S: relay delivers event
  S->>O: cancel upcoming sessions + SessionCancelled (one transaction)
  O->>N: relay delivers each cancel
  N->>N: message for student and coach
```

**Booking** is decided by the database, not the service code:

```mermaid
flowchart TD
  A[POST /sessions] --> C{held by someone else?}
  C -- yes --> X2[409 SlotHeld]
  C -- no --> B{student active?}
  B -- no --> X1[403 StudentNotActive]
  B -- yes --> D[transaction: per-student advisory lock]
  D --> E{fewer than 3 upcoming?}
  E -- no --> X3[409 UpcomingLimitReached]
  E -- yes --> F[insert session]
  F -->|unique index on block| X4[409 SlotTaken]
  F -->|exclusion constraint on student| X5[409 StudentBusy]
  F --> G[201 + SessionBooked event]
```

## Technical choices

- **NestJS 12, Prisma 7, Postgres 18**: Postgres for unique indexes and `GiST` exclusion constraints;
  Prisma for migrations and typed queries (constraints are raw SQL in migrations).
- **Redis 8** only for slot holds. **zod** for contracts shared by API and web.
- **React 19, Vite, TanStack Query, Tailwind 4**, Testing Library. No router (the role picks the
  screens; cost: no deep links) and no component library (visual design is out of scope).
- **Node 26 LTS**. Prisma warns it is not on its supported list; it works, fallback is `node:24`.
  Time-zone maths uses built-in `Temporal`, no library. TypeScript pinned to 6.0.3
  (typescript-eslint does not support 7 yet).
- **Tests**: Vitest against real Postgres and Redis, no mocks; one test per spec scenario. Web tests
  use an injected fake `fetch` and check screens and messages only; business rules are tested once,
  in the API. Required cases (double booking race, overlap and touching blocks, 3-session cap, 24 h
  boundary, Toronto/Vancouver/Paris and DST, suspended student) are in
  `packages/api/src/scheduling/*.e2e.test.ts` and `lifecycle.e2e.test.ts`.

## Assumptions and trade-offs

- **Login is a user picker with a signed token.** The brief's versions conflict (English: simple
  authentication; French: a list to pick the user is enough). `GET /users` is public, `POST /login`
  returns an HMAC-SHA256 token (8 h, no revocation) that every route checks. No passwords, so anyone
  can act as anyone; the token only stops edits. Set a real `AUTH_SECRET` outside local use.
- **Postgres decides double booking.** A partial unique index (one booked session per block) and
  exclusion constraints (no overlapping blocks per coach, no overlapping booked sessions per student)
  make the race lose in the database; the API maps the error to 409. Trade-off: the service reads
  driver codes (`23505`, `23P01`).
- **The 3-upcoming cap is a per-student advisory lock plus a count**, since a count across rows cannot
  be an index. Trade-off: every writer must take the lock; there is one booking path, and a race test.
- **Holds are advisory and fail open.** A student holds a slot for 10 s (`POST /holds`); another
  student's booking then gets 409 `SlotHeld`. A hold never grants a booking. If Redis is down (200 ms
  timeout) booking works and `POST /holds` answers 503. Holds vanish on a Redis restart.
- **Outbox between modules.** Events are written in the same transaction as the change, relayed every
  500 ms, delivered at least once to idempotent handlers. A failing handler blocks later events.
- One role per user (`student`, `coach`, `enrollment`, `admin`; admin passes wherever enrollment does).
- A student with no enrollment row is not enrolled and cannot book. Registration is out of scope.
- Suspending cancels upcoming sessions (reason `student_unavailable`, the 24 h rule does not apply);
  reactivation does not restore them. A suspended student still sees their sessions and may still
  cancel.
- A student cannot hold two overlapping sessions (back-to-back is fine). A block that has ever had a
  session cannot be deleted; there is no edit, delete and publish again.
- Blocks are 30 or 60 minutes, entered as wall time in the coach's zone, stored as UTC, shown in the
  viewer's zone. Weeks start Monday. A time that occurs twice at a clock change means the earlier one;
  a skipped time is refused (422).
- Test dates use July: Node 26's tzdata already treats Vancouver as permanent daylight time in winter.
- Another user's session or block reads as 404, not 403. Invalid bodies give 422 `InvalidRequest`.
  Errors are `{ statusCode, error: "Code" }`.
- Messages store structured data (kind, session, start instant), not text; the web app words them.

### Rejected and cut

- Direct calls between modules for suspension and notifications: rejected for the outbox, which
  keeps Scheduling unaware of Enrollment and Notifications.
- Service-side overlap and double-booking checks alone: rejected, they lose races. The database
  enforces them.
- Redis holds as the authority, a circuit breaker and SSE live updates: cut. Holds are advisory,
  fail open and the web polls every 10 s.
- Redux or Zustand (nothing is global except the signed-in user) and effects with local state per
  screen (hand-rolled loading and stale state): rejected for TanStack Query.
- React Router and protected routes: rejected, a dependency and a layer for four screens.
- A date library for time zones: rejected for built-in `Temporal`.
- Student and coach deactivation: cut for time (see Next steps).
- Review findings fixed, not left: the outbox relay now survives a failed run, a reactivated student
  keeps their sessions, no hold on an already booked slot, the enrollment check runs outside the
  booking transaction (pool exhaustion risk), `REDIS_URL` is required.

## Trying it

Rules worth clicking through, as a seeded user, with the test that covers each:

| Rule                | Try                                                     | Expect                              | Test                                                     |
| ------------------- | ------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------- |
| Overlap vs touching | Dana: publish inside an existing block, then at its end | 409 `BlockOverlaps`, then accepted  | `availability.e2e.test.ts`                               |
| Viewer's zone       | Dana's 09:00 block as Alex, Bea, Chloé                  | 9:00 AM, 6:00 AM, 3:00 PM           | `availability.e2e.test.ts`, `student.test.tsx`           |
| Double booking      | Two students book one slot at once                      | One 201, one 409 `SlotTaken`        | `booking.e2e.test.ts` "Concurrent bookings of one slot"  |
| 3-session cap       | Alex books a fourth                                     | 409 `UpcomingLimitReached`          | `booking.e2e.test.ts`                                    |
| 24 h cancel         | Cancel a session under 24 h away                        | 409 `CancellationTooLate`           | `cancellation.e2e.test.ts` (clock fixed at the boundary) |
| Suspended student   | Eli suspends Chloé                                      | Banner, no Book, sessions cancelled | `booking.e2e.test.ts`, `lifecycle.e2e.test.ts`           |
| Hold                | Bea clicks Book, Alex books the slot within 10 s        | 409 `SlotHeld`                      | `holds.e2e.test.ts`                                      |
| Redis down          | `docker compose stop redis`, book                       | Booking works, holds 503            | `holds-redis-down.e2e.test.ts`                           |

## Next steps

In the order I would do them:

- Student and coach deactivation (cancel sessions, remove open blocks): one outbox event type and
  handler each; the coach active check in booking.
- Read enrollment status inside the booking transaction, closing a millisecond window where a
  suspension landing between the check and the lock is missed; check suspension at hold time.
- Outbox hardening: retry limit and dead letter, validate payloads.
- Live updates (SSE over Redis) instead of 10 s polling; circuit breaker and degraded `/health` for
  Redis.
- Real authentication; SMS and email channels; coach view of booked sessions; web routing,
  accessibility audit and browser tests.

## AI tools used

- **Claude Code (Anthropic)**, agentic build: it planned, designed, wrote code and tests, ran the
  gates and committed. I set the brief, the rules in `CLAUDE.md` and the decisions, and reviewed the
  result. No other AI tool was used.
- **OpenSpec** (CLI driven by Claude) kept a proposal, design with rejected alternatives, scenario
  specs and tasks per change. Local, not committed.
- **Tests first**: each scenario became a failing test against the real database, then the code.
- **Independent reviews** (`/code-review`) after scheduling, after slot holds and over the web app,
  with fixes folded into the commit they belong to.
- Cut on purpose: the first hours were too process-heavy, so I trimmed the process and kept the
  structure; slot holds were limited to Redis holds; deactivation went to Next steps.

Time spent, from `git log`: first commit 2026-11-30 18:41, last about 21:14 (roughly 2h30m wall
clock between commits, not hours of attention).
