# 0002: Reasons are data, not sentences

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

Every blocked or at-risk mission carries the reasons behind its status (see [rules](../rules.md)). The
dispatch board shows them in a side panel, a table and a phone sheet. Tests, the simulator and later
the database read them too. A mission can have several reasons at once; the worked example in the rules
has two.

## Options considered

1. **Sentences from the domain** ("Not cleared for rain on corridor A, 21:00-03:00"). Easy to show,
   but the UI can't change wording, format times for the viewer, or highlight the corridor. Tests end up
   matching strings.
2. **Codes only** (`rain-not-cleared`). Stable and easy to test, but the UI can't say which rain
   window or pass time caused it without running the rules again.
3. **A code plus the facts behind it** (`{ code: "rain-not-cleared", corridor: "A", rain: { start,
end } }`). This is a TypeScript union with one shape per code.

## Decision

Option 3. Rules return reasons as a code plus fields; the UI turns them into words.

## Consequences

- Wording, time formatting and translation live in the UI, in one place per code.
- Tests compare codes and fields, not text.
- The compiler flags any UI that doesn't handle a new code, once the UI switches on `code`.
- Adding a fact to a reason is a type change that every reader sees.
- Revisit if reasons need to be stored or sent somewhere that can't share the TypeScript types; then
  they get a Zod schema at that edge.
