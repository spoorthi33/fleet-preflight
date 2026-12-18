# Review rules

Rules for code review, in addition to `AGENTS.md`.

- Domain functions stay pure: no `Date.now()`, no `fetch`, no other I/O.
- Time math uses Temporal.
- Every blocked or held state shown to a user carries a reason.
- No real company names, secrets or keys.
- Skip style comments that the formatter or linter already covers.
