# AGENTS.md

Fleet Preflight: launch readiness and dispatch for a fictional driverless truck fleet,
built to keep up on bad nights. All company names, trucks, routes and data are fictional.

## Where things live

- `packages/domain`: pure TypeScript rules (eligibility, state machines, reasons). No I/O.
- `packages/sim`: seeded fleet simulator and storm scenarios.
- `apps/web`: React app (dispatch board, recovery views).
- `supabase/`: migrations (append-only), Edge Functions, pgTAP tests.
- `docs/decisions/`: one ADR per decision someone could question.
- `docs/assumptions.md`: every invented rule and simulated rate.

## Commands

Created in task P0-1. Keep this list true as scripts change.

- Install: `pnpm install`
- Dev server (web): `pnpm dev`, then open http://localhost:5173
- Lint: `pnpm lint` (Oxlint, type-aware)
- Format: `pnpm format`; check only: `pnpm format:check`
- Typecheck: `pnpm typecheck`
- Unit and property tests: `pnpm test`; one file: `pnpm vitest run path/to/file.test.ts`
- Replay a fast-check failure: pass `{ seed, path }` from the failure message to `fc.assert`.
- Unused files, exports and dependencies: `pnpm knip`
- Build every package that has a build script: `pnpm build`
- Local database: `pnpm db:start`, `pnpm db:reset`, `pnpm db:test` (pgTAP). Added in a later task.
- End-to-end: `pnpm e2e`. Added in a later task.

## Conventions

- A rule returns a decision plus its reasons. A "no" is a value, never an exception.
- Time uses the Temporal API only. Store UTC. Inject the clock; never read it inside domain code.
- Postgres enforces every invariant (constraints, exclusion constraints, transactions).
- Migrations are append-only. Never edit one that has been applied.
- Every table has row-level security on and explicit grants. Nothing is exposed by default.
- No slow or outside work inside a database transaction. Queue it with Supabase Queues.
- Validate data at the edges with Zod.
- Name things in domain words: mission, truck, trailer, terminal, hold, pass, lane. No `utils/`.
- Tests are reproducible: fixed seeds for simulators; property tests use a random seed and print it
  on failure; injected clock, no sleeps.

## Workflow

- One issue, one branch, one pull request. Commit messages follow Conventional Commits.
- Plan before editing. Write the failing test before the fix.
- Never commit secrets. `.env*` is ignored; `env.example` lists variable names only.
- No real company names in code, docs or data.
- Keep code, commits, pull requests and docs about the project only.

## Gotchas

- (Add each one the first time it bites.)
- Safari doesn't ship Temporal yet. The web app needs a Temporal polyfill when it first uses
  Temporal. Node 26 has Temporal built in, so `domain`, `sim` and tests don't.
- Claude Code can't read or write .env files (deny rule); the owner creates them. The rule matches
  every name starting with `.env`, and an allow rule can't override a deny, so a template, if we ever
  need one, is named `env.example` (no leading dot).
