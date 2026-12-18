# 0004: Browser tests run the production build, offline, with no retries

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

Until P0-11, each UI change was checked by hand with Playwright run outside the repo. The checks that
matter most depend on real browser behaviour: timing (the opening screen, its 2.5 s fallback), focus
when the layout changes at 1024 px, scrolling, and accessibility. Unit tests in Node can't see any of
it. A required CI check has to be trustworthy in both directions: a red run means a real bug, and a
green run means the board works as shipped.

## Options considered

1. **Test the dev server, with retries (Playwright's usual CI setting of 2).** Starts fast. But dev
   mode isn't what ships: there's no minification and modules load differently. Speed Insights loads a
   different script in dev than in production. Retries also turn a timing bug into a test that passes
   on its second try, which nobody looks at.
2. **Test the production build, allow outside requests.** It is what ships, but a test then depends on
   Vercel's script host and anything else the page reaches. An outage elsewhere fails our check.
3. **Test the production build (`vite build`, then `vite preview`), block every outside host, no
   retries.** Each run builds first. A fixture aborts requests to any other host, and answers
   same-origin `/_vercel/**` (Speed Insights) with an empty 200. Any page error or `console.error`
   fails the test.

## Decision

Option 3. Chromium only, at 1440×900 and 390×844. A test that fails once is a bug to find, so CI keeps
the trace and a screenshot of each failure as an artifact.

## Consequences

- A failure points at our code, not at the network, and it reproduces with the trace.
- Tests that wait on time must not race the clock. The opening tests pause its CSS animations and
  freeze page timers with `page.clock`, and measure durations inside the page.
- Every run pays for a build (about 1 s today).
- New outside services need a stub in the fixture, or their tests fail. That's deliberate.
- Before a merge, a new or changed test runs 20 times locally (`--repeat-each=20`) with zero failures.
- Revisit if we need Safari or Firefox coverage (Temporal comes from a polyfill there), or if the
  build becomes slow enough to share across jobs.
