# AGENTS.md

Fleet Preflight: launch readiness and dispatch for a fictional driverless truck fleet,
built to keep up on bad nights. The towns are real; company names, trucks, missions and data are fictional.

## Where things live

- `packages/domain`: pure TypeScript rules (eligibility, state machines, reasons). No I/O.
- `packages/sim`: the hand-written demo night the board shows (`demoNight({ rainOnCorridorA })`),
  checked against the domain rules by its tests.
- `apps/web`: React app (the dispatch board), its browser tests (`e2e/`) and the image scripts
  (`tour/`).
- `docs/decisions/`: one ADR per decision someone could question.
- `docs/assumptions.md`: every invented rule, number and simplification.

## Commands

Created in task P0-1. Keep this list true as scripts change.

- Install: `pnpm install`
- Dev server (web): `pnpm dev`, then open http://localhost:5173
- Lint: `pnpm lint` (Oxlint, type-aware)
- Format: `pnpm format`; check only: `pnpm format:check`
- Typecheck: `pnpm typecheck` (`packages/domain` has two tsconfigs: code with no Node types, and
  tests)
- Unit and property tests: `pnpm test`; one file: `pnpm vitest run path/to/file.test.ts`
- Replay a fast-check failure: pass `{ seed, path }` from the failure message to `fc.assert`.
- Unused files, exports and dependencies: `pnpm knip`
- Build every package that has a build script: `pnpm build`
- Blocked words: `node scripts/check-blocked-words.ts [--range <base>..<head>]` (default
  `origin/main..HEAD`)
- Browser tests (Playwright, Chromium, with axe): `pnpm e2e`. Builds the web app and tests it in
  `vite preview`.
  - First time only: `pnpm --filter @fleet-preflight/web exec playwright install chromium`
  - One file: `pnpm --filter @fleet-preflight/web exec playwright test e2e/night.spec.ts`
  - Flakiness check: add `--repeat-each=20`.
- Every image (local tools, not in CI): `pnpm tour [--theme light|dark]` (default dark). It writes the
  stills, then the tour GIF `docs/images/tour.gif` and `apps/web/tour-output/tour.mp4` (ignored). Needs
  ffmpeg and the network (the real map tiles).
  - Stills only: `pnpm stills`: `docs/images/board-{1440,390}{,-dark}.png` and
    `apps/web/public/og-image.png` (dark).

## Checks

- main is protected by .github/rulesets/protect-main.json; change the file and the live ruleset together.
  Repo merge settings: squash only, title = PR title, message = commit messages, branch deleted on
  merge.
- Merge with the default squash message. Guard can't see edits made in the merge dialog.
- Guard (`.github/workflows/guard.yml`, on every pull request): `gitleaks` scans the PR's commits for
  secrets; locally, Lefthook's pre-commit runs it on staged changes if gitleaks is installed.
- Blocked terms: a private list of terms that must never be committed (such as real company names)
  lives outside the repo, as the `BLOCKED_TERMS` CI secret and `~/.config/fleet-preflight/blocked-terms.txt`
  locally. Only the owner edits either; agents never read or print them.
  - CI (Guard) checks the tree, the commits, and the PR title and description; the pre-push hook checks
    the tree and commits of the branch you're on. Both print only locations.
  - If the secret is missing, every PR fails until the owner recreates it. Never turn off the ruleset to
    get around it.
  - Matching is case-insensitive substrings, one line at a time, so prefer single words.

## Conventions

- A rule returns a decision plus its reasons. A "no" is a value, never an exception.
- Time uses the Temporal API only. Store UTC. Inject the clock; never read it inside domain code.
- Validate data at the edges with Zod.
- Name things in domain words: mission, truck, trailer, terminal, hold, pass, corridor (a stretch of
  road; weather is forecast per corridor), lane (a terminal-to-terminal route over one corridor, either
  direction). No `utils/`.
- Tests are reproducible: fixed seeds for simulators; property tests use a random seed and print it
  on failure; injected clock, no sleeps.

## Workflow

- One issue, one branch, one pull request. Commit messages follow Conventional Commits.
- Plan before editing. Write the failing test before the fix.
- Never commit secrets. `.env*` is ignored; `env.example` lists variable names only.
- No real company names in code, docs or data.

## Gotchas

- (Add each one the first time it bites.)
- Safari doesn't ship Temporal yet. `apps/web/src/main.tsx` loads `temporal-polyfill` only when
  `Temporal` is missing, then imports the app. Domain and sim create Temporal values at module load,
  so nothing may import them statically from `main.tsx`. Node 26 has Temporal built in, so
  `domain`, `sim` and tests don't need it.
- `pnpm add` of a version newer than pnpm's release-age policy doesn't fail: it adds the version to
  `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`, which skips the check for it. After every
  `pnpm add`, check that file is unchanged; if not, revert it and pin an older version.
- Browser tests: `page.goto` resolves before the app mounts, because `main.tsx` awaits its imports. Wait
  for something the app renders before asserting that something is absent. Init scripts also run in
  `about:blank`, where `sessionStorage` throws, so check `location.origin` first.
- Browser tests never reach the map service: the fixture answers its style URLs with a stub style.
  To test the fallback, `test.use({ mapService: "blocked" })` (see `apps/web/e2e/map-service.ts`).
- Prettier reads `.prettierignore` from where it runs. Run `pnpm format` from the root; run inside
  `apps/web`, it reformats the generated `road-shapes.json`.
- Start each task's session inside the worktree it edits; the stop hook checks CLAUDE_PROJECT_DIR.
- MapLibre's CSS makes its container `position: relative; overflow: hidden`, which overrides
  Tailwind's `absolute inset-0` and leaves a zero-height, empty map. Size the container with
  `h-full w-full` inside a box that has a height (`apps/web/src/ui/map-box.ts`).
- MapLibre 6 loads its worker from a URL next to its own module, which Vite doesn't emit.
  `RealMap.tsx` imports `maplibre-gl/dist/maplibre-gl-worker.mjs?url` and calls `setWorkerUrl`; keep
  both when upgrading MapLibre.
- Claude Code can't read or write .env files (deny rule); the owner creates them. The rule matches
  every name starting with `.env`, and an allow rule can't override a deny, so a template, if we ever
  need one, is named `env.example` (no leading dot).
- Link previews (LinkedIn and others) cache the image by its URL. Whenever `apps/web/public/og-image.png`
  changes, bump `?v=` on og:image and twitter:image in `apps/web/index.html` and in
  `apps/web/src/page-meta.test.ts`.
