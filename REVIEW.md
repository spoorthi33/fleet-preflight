# Review rules

Rules for code review, in addition to `AGENTS.md`.

- Every database invariant has a test: pgTAP, or a concurrency test with two clients.
- No network calls, sleeps or other slow work inside a database transaction.
- New tables: created by a migration, row-level security on, explicit grants. Applied migrations are never edited.
- Domain functions stay pure: no `Date.now()`, no `fetch`, no Supabase client.
- Time math uses Temporal.
- Every blocked or held state shown to a user carries a reason.
- No real company names, secrets or keys.
- Skip style comments that the formatter or linter already covers.
