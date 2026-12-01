# ChallengeU take-home: Coaching Session Booking

Real job-process take-home. Brief: `CHALLENGE.md`. State and decisions: `HANDOFF.md`.
Own git repo; deliverable is this repo on GitHub. Process files are gitignored.

## Working agreement

- Agentic build: Claude plans, designs, writes code and tests, and delivers the take-home. User
  reviews afterwards.
- Decide with sensible defaults. Ask the user only for genuinely blocking choices. Record every
  decision with its rejected alternative in the OpenSpec design.
- Process: OpenSpec. Baseline in `openspec/specs/`, one change per slice (availability, booking and cancel are one change, `scheduling`)
  (proposal, design, tasks, scenario deltas). Plan foundations up front, plan each feature
  just in time.
- Tests first: each scenario becomes a failing test, then implementation. Tests assert
  behaviour, not implementation.
- Test rules:
  - One test per spec scenario, happy or failure. A test with no scenario gets deleted.
  - Assert behavior through the public interface, never internals. Real DB, no mocks.
  - Each rule tested at one level only.
  - Before adding a test, name the bug it catches that no existing test catches.
- Gates (one command, in Docker): `tsc --strict` + `noUncheckedIndexedAccess`, ESLint
  (no-floating-promises), Prettier, tests. Report real output, never "should work".
- Required tests: concurrent double booking (exactly one wins, enforced by DB), overlap and
  touching blocks, 3-upcoming cap, 24h cancel boundary, DST/zones (Toronto, Vancouver,
  Paris), suspended student can view but not book.
- Small slices. One independent review (/code-review or fresh subagent) at the end, not per slice.
- Lean: smallest thing that satisfies the brief. Few dependencies, few files, few
  layers. Challenge any abstraction, library or tool not tied to a stated business
  change. Docs and diagrams earn their place the same way.
- Record every assumption as it is made (feeds the README).
- Work through task groups without stopping between them. Report when a change is done.
- No branch per change from here on. Commit when an OpenSpec task group (a `##` section of a
  change's `tasks.md`) completes and gates are green. One small commit per group, real
  timestamps, no squash, no review-fix follow-up commits (fix before committing). Never push
  unless asked.
- Time box: the budgets in `PLAN.md` "Time management" are real. When a change passes 150% of its
  budget, cut scope inside it and move on. Scheduling tests are never cut. Slot holds are the
  first thing cut.
- MVP focus: scope is the brief's sections 3 and 4 plus the tests in `PLAN.md`. A task that does
  not serve one of those lines goes to README "next steps". No new dependency, service, package
  or document without naming the brief line it serves. No speculative tests.
- Honesty: README must state which AI tools were used and how. Never help hide AI use.

## Verify

`./scripts/check.sh` runs the gate (tsc, ESLint, Prettier, tests) in Docker. Run before every
commit and before claiming done.

## NestJS conventions (`packages/api`)

SOLID only where Nest gives it for free. No extra layers, no interface per class.

- Controllers are thin: routing, auth guard, input parsing. Business rules live in services.
- One module per slice (`scheduling`, `notifications`, `identity`, `enrollment`, `outbox`). Cross-module
  use goes through exported providers, never another module's internals.
- Constructor injection only. No `new Service()`, no module-level singletons.
- Depend on an abstraction (abstract class as Nest token, like `EnrollmentPort`) only when a second
  implementation is real or tests must swap it (clock, channel). Otherwise inject the concrete class.
- A service with two reasons to change gets split. Name the reason before splitting.
- DTOs = zod schemas in `packages/shared`, one source of truth for API and web (`z.infer` for types).
  No `class-validator` classes, no duplicate request types in `api`. Parse untrusted input
  (`@Body`, `@Query`, `@Param`) with the shared schema; never trust a bare type annotation.
- DB invariants (double booking, caps) are enforced by the DB, not by service code alone.

## Environment

- Everything runs in Docker Compose. Commands run via `docker compose exec api <cmd>`. No bare
  node/npm on host. Environments (`development`, `test`) selected by `NODE_ENV`.
- OpenSpec CLI via `npx @fission-ai/openspec@2.2.0`.

## Open decisions

Stack and architecture: `PLAN.md` (working notes, "Time management" has budgets and cut order).
Auth is decided: pick-user login with a signed token (identity change). Document it in the README
as the resolution of the EN/FR brief conflict.
