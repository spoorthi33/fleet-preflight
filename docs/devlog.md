# Devlog

Newest first. What happened, what surprised me, what I'd do differently.

## 2026-12-18: P0-13 dark visuals

- The tour GIF is now dark: `pnpm tour` takes `--theme light|dark` (or `--theme=…`), default dark.
  Dark: 31.7 s, 12 fps, 960×600, 7.13 MB, every caption number checked as before.
- The overlays follow the page's theme, read from the `dark` class on `<html>` when each is drawn:
  - on dark, a light caption pill with dark text;
  - a near-black halo around the theme's brighter accent;
  - a dark end-card backdrop.

  The cursor keeps its dark fill and white edge, which reads on both.

- `pnpm stills` (`apps/web/tour/stills.ts`) writes the README screenshots, light and dark at
  1440×900 and 390×844, and the 1200×630 link preview, in dark. `pnpm tour` takes them too, so one
  command rebuilds every image. The board is shown as it opens: rain on, the intro note closed, the
  opening skipped. Motion is reduced, so the logo truck is parked. Before each shot it checks the
  theme, the rain switch, 4 blocked and the open mission, and it fails over 300 KB. Sizes are
  73–160 KB.
- The README shows the dark screenshots to dark-mode visitors with `<picture>` and
  `prefers-color-scheme`, and the light ones to everyone else.
- Surprise: the old light screenshots and the link preview still showed the towns' old names from
  before P0-10. Making them reproducible fixed that.
- `tour/browser.ts` holds what both share: serving the build, and a context that reaches only the
  app and the map service. Speed Insights is answered with nothing, and any other host is aborted;
  before this, the tour aborted only the Vercel hosts. The storage keys and the map service's
  address come from the app's modules (`intro.ts`, `opening.ts`, `theme.ts`, `map/style.ts`), which
  Node imports directly because they have only type imports.
- Review fixes:
  - All or nothing: the tour is recorded and checked, and the GIF made in a temp folder. Then the
    stills are taken into memory and checked. Only then are the GIF and all five PNGs written, so a
    failed or interrupted run changes no image. Checked by interrupting a run mid-tour: every
    image's timestamp was unchanged.
  - Chromium starts inside the block that stops the server, so a failed launch no longer leaves
    `vite preview` holding the port. Checked with an empty browsers folder.
  - The ready check needs a success (2xx) answer; any answer only means the port is busy.
  - Arguments: `--theme=…` works, and anything unknown stops the command, so a typo can't make the
    wrong images. `pnpm stills` takes no options.
- Two runs in a row gave byte-identical stills.

## 2026-12-18: P0-12 tour GIF

- `pnpm tour` (`apps/web/tour/tour.ts`) builds the app, serves it with `vite preview` on port 4174,
  and drives it with Playwright's library API in a fresh context at 1280×800, recording video. The
  fake cursor, captions, arrows and end card come from an init script (`tour/overlay.ts`), placed
  from the real elements' bounding boxes. The app's code is unchanged. The real mouse moves with
  the fake cursor, so hover states are real. Speed Insights is answered with nothing; map tiles load
  for real.
- An init script closes the intro note and stores the light theme in `localStorage`.
  `sessionStorage` stays empty, so the opening plays.
- Every number in a caption is read back from the page first (trucks and trips from the timeline,
  Blocked from the status chips), so a changed demo night stops the script instead of producing a
  wrong GIF.
- The storyboard had the Assign before rain off. Assigning T-014 to M-112 fixes the one trip that
  rain off leaves blocked (its pass runs out), so "Rain off: only 1 trip blocked" would have been
  false. Rain off and on now comes first.
- After the Network click, the script watches the map service's requests at the context level, and
  shows the caption once at least one tile was asked for and none has been in flight for 800 ms
  (10 s cap). MapLibre asks for tiles from its worker, so first a probe checked that Chromium's
  context `request` and `requestfinished` events include them. They do (`/planet/…/6/17/23.pbf` and
  the rest).
- Result: 31.3 s, 12 fps, 960×600, 7.64 MB (sizes in decimal MB, as the script prints them). The
  first encode was 13.2 MB at 12 fps, and only 8 fps at 800 px fit. Two things cut it without
  lowering fps or width:
  - `mpdecimate` drops frames that barely change. The GIF holds the last frame instead, so a held
    caption costs almost nothing. `max` is how many frames in a row it may drop; at fps / 2 − 1 a
    frame is still kept every half second. Without it the end card shrank to one frame and the GIF
    lasted 27 s.
  - A light denoise (`hqdn3d=2:2:3:3`). Playwright's VP8 video has compression noise, so frames that
    look the same differ, and the GIF stores them again. Text stays sharp.
- Surprise: the opening costs the most. Its rain streaks move across the whole screen, so its 3 s
  were 4.7 MB of the first 9.1 MB encode.
- Review fixes:
  - The script refuses to start if something already answers on port 4174, and fails if its own
    server exits before answering. Ctrl-C stops the server, which runs in its own process group.
  - The video is trimmed at the opening's first frame.
  - Over 35 s the script stops without replacing the GIF.
  - Pacing uses `performance.now()`, which is monotonic. This is elapsed time, not domain time, so
    the Temporal rule doesn't apply, as in P0-10.
- `tsconfig.tour.json` type-checks the tour: Node types, DOM types for the code that runs in the
  page, and the flags for running `.ts` directly under Node.

## 2026-12-18: P0-10 real map and real towns

- Renamed the terminals to real towns: Larkfield → Cleveland, Stonebridge → Erie, Pinecrest →
  Youngstown, Willowmere → Canton, Kettle Rock → Pittsburgh. Lanes, corridors and mission times are
  unchanged. Nothing ranks by terminal name, so every verdict is the same: 4 blocked, 2 at risk,
  1 reassigned, 8 ready with rain; 1, 1, 1, 12 without. The P0-5 entry below keeps the old names.
- The Network view is now a MapLibre map on OpenFreeMap tiles (ADR 0003), with the drawn map as the
  fallback. Road shapes come from one OSRM run per lane (`node scripts/fetch-road-shapes.ts`). The
  script checks from the route's step refs that A uses I-90, C I-79 and E I-77. Simplified to
  0.0005° (under 2 px at zoom 11), six lanes come to 14,035 bytes.
- Bundle, against main at d8ecc28: initial JS 296.55 → 299.52 kB raw (+2.97), 92.71 → 95.06 kB gzip
  (+2.35); CSS 24.20 → 26.57 kB (+2.37, +0.41 gzip). The map chunk is 1,115 kB (311 kB gzip), plus
  71 kB CSS and a 525 kB worker, loaded the first time the Network view opens. Rolldown moved 18 kB
  of board code that both sides use into a shared chunk, which counts in the initial figure.
- The radar is a seeded heatmap along route A's road (`radarPoints`), with a slow sway east and back
  (`driftRadar`), both pure and property-tested. The first version was solid red: 14 points per cell
  within 6 km saturate the heatmap. Wider cells, strengths skewed towards light rain and a lower
  intensity give mostly green with a few yellow to red cores.
- Surprise: the first screenshots showed an empty map, though the markers and attribution were in
  the DOM. MapLibre's CSS sets `.maplibregl-map { position: relative; overflow: hidden }` on the
  container, which overrode Tailwind's `absolute inset-0`: zero height, everything clipped. The
  container now fills its box by size (`h-full w-full`).
- Surprise: MapLibre 6's ES module loads its worker from `new URL("./maplibre-gl-worker.mjs",
import.meta.url)`, which Vite's bundle doesn't have. A `?url` import emits the worker as an asset,
  and `setWorkerUrl` points MapLibre at it.
- MapLibre 6 is WebGL2-only, so the fallback check asks for `webgl2` and nothing else.
- The board builds a new night on every click. Keyed only on the night object, the map would have
  rebuilt its markers and reset the radar on each selection. `mapSignature` (terminals, lanes with
  counts, rain) decides when the map redraws.
- OpenFreeMap's place layers use expression filters today. The label hiding also handles legacy
  filters and layers with no filter, because the two syntaxes can't be mixed in one `all`.
- Checked with Playwright 1.66.0 (outside the repo) on the production build at 390 and 1440 px:
  - Light and dark, with the live theme switch both ways: routes and radar survive the restyle, and
    no town is named twice in either style.
  - Rain on and off; selecting a mission keeps the same markers.
  - Reduced motion holds the radar still. A plain wheel scrolls the page and shows the Ctrl hint;
    Ctrl + wheel zooms.
  - At zoom 11, routes C and D sit on the roads.
  - Blocking tiles.openfreemap.org shows the fallback.
  - Leaving and reopening the view leaves one map, in the dev build (StrictMode) and the production
    build.
  - No console errors apart from the blocked request.
- Review fixes:
  - Before the map is ready, only a failed request for the style itself sends it to the fallback
    (`isStyleLoadError`). Sprite, glyph, source and tile errors never do.
  - The 8 s limit starts when the map is created, so a slow download of the map chunk doesn't use it
    up. The chunk download has its own 20 s limit.
  - Badges and radar use the same straight-line fallback as the route line, for a lane with no
    fetched shape.
  - The label hiding read `name` while the labels show `coalesce(name_en, name)`, so it now checks
    both fields.
  - The road-shapes script parses the routing response with Zod (a root dev dependency, script only).
- After P0-11 merged, the Network view's axe and focus tests failed: the guard aborted the style
  request, and Chromium logs that as `Failed to load resource: net::ERR_BLOCKED_BY_CLIENT`, a
  `console.error`. The fixture now serves a stub style for the map service by default, so those tests
  get the real map without the network. `test.use({ mapService: "blocked" })` leaves the service
  blocked and expects its abort messages.
- New browser tests (`e2e/map.spec.ts`): terminal names, badges and rain label with the stub style,
  and after the rain switch; a live theme switch to the dark style; the fallback with the service
  blocked; the real map surviving an aborted sprite and glyphs.
  - The theme test caught a real bug. The style URLs had moved to a shared constant, one call still
    used the old name, and Vite builds without type-checking.
  - The sprite test passes even with the old "any error before ready" rule, because MapLibre 6.22
    fires `style.load` before the sprite request settles. The unit tests cover the rule itself.
- Second review, fixed:
  - A lane finds its road whichever way round the night lists it; a road fetched both ways keeps
    its own.
  - If setup after creating the map throws, the map is removed, so its WebGL context is freed.
  - When the drift stops (reduced motion, a hidden tab, unmount), the radar goes back to its
    starting position. A browser test compares screenshots of the map without its corners: on the
    phone, the card's rounded border repaints its four corner pixels one colour level off.
  - Radar and route updates catch their failures: ignored once the map is removed, a
    `console.warn` while it is up.
  - The dark attribution box mixes the page's `--surface` instead of copying its value.
- Animation time (the radar drift) counts milliseconds on purpose: it isn't domain time, so the
  Temporal rule doesn't apply to it.

## 2026-12-18: P0-11 browser tests and an accessibility check

- Playwright 1.66.0 and @axe-core/playwright 4.14.1 now run in the repo (`pnpm e2e`) and in a new
  required CI job, `e2e`.
  - They test the production build in `vite preview`, in Chromium, at 1440×900 and 390×844 (with
    touch).
  - A fixture blocks every outside host, answers Speed Insights' same-origin script with an empty
    200, and fails a test on any page error or `console.error`. No retries; failures keep a trace and
    a screenshot, which CI uploads. Why: [ADR 0004](decisions/0004-browser-tests.md).
- What they cover:
  - the opening screen: plays once per tab, click and key skip it, reduced motion, and the 2.5 s safety
    net with animations off;
  - the night's counts with rain on (4, 2, 1, 8) and off (1, 1, 1, 12);
  - Assign on desktop and phone;
  - the focus and scroll checks from P0-8 that I had been doing by hand;
  - the theme menu from the keyboard;
  - axe on every view, theme and size, with and without a mission open.
- Mission ids, trucks and terminal names come from the demo night through `board-state.ts`, so the
  tests survive renames.
- axe found three problems, all now fixed with no rule exclusions:
  - Timeline bars had an `aria-label` that said "to" where the bar shows "→" (serious, WCAG 2.5.3).
    The bar is now named by its own text, with the arrow read as "to" and the time after it.
  - On a phone, the corridors table scrolls sideways but nothing in it took focus (serious). The
    scroll box is now a named section that takes focus while it scrolls, and not at widths where
    the table fits.
  - The toolbar was outside every landmark (moderate). It is now a named section.
- Surprise: init scripts also run in `about:blank`, where `sessionStorage` throws. That page error
  failed every test until the script checked the origin.
- Surprise: `page.goto` returns before the app mounts (`main.tsx` awaits the polyfill check), so
  "the layer is gone" passed before the layer had appeared. Tests now wait for the layer first.
- Surprise: a style added from an init script was sometimes lost (`document.documentElement` was still
  null), so the opening's drive ran anyway. Styles now go into the served HTML via `page.route`.
- Surprise: Chrome puts a space around every visually hidden span in an accessible name, even before a
  comma ("Stonebridge , 21:30"). A test on the exact name caught it. The bar now has one hidden span
  after the origin.
- Oxlint's `no-noninteractive-tabindex` doesn't see a section's implicit region role, and writing the
  role out fails `no-redundant-roles`. One commented inline disable on the corridors scroll box.
- The whole suite 20 times (`--repeat-each=20`): 1040 tests, 860 passed, 180 skipped (phone-only or
  desktop-only tests in the other project), 0 failed.
- Not covered yet: the real map (P0-10) isn't on main. Its tests come with it.

## 2026-12-18: P0-9 README, link preview and opening

- The README now says what the board is, how it decides (from the real constants in
  `packages/domain`), how the modules fit together, and how to run and check it, with screenshots
  at 1440 and 390 px.
- Link previews: Open Graph and Twitter tags with absolute URLs, a 1200×630 `og-image.png`, an SVG
  favicon of the square mark that switches colors with the system theme, and an apple-touch-icon. A
  test checks that the URLs are absolute and that every linked file is in `public/`.
- Vercel Speed Insights, pinned to 2.1.1, mounted once at the app root. It renders nothing.
- A truck drawing replaces the square mark in the app bar and drives in once. On the first load in
  a tab, a 1.5 s opening shows it driving through the rain over the board, which renders underneath
  from the start. The decisions (play or not, how the logo arrives) are pure functions in
  `opening.ts`, tested in Node.
- Surprise: React has no `onAnimationCancel`, so typecheck rejected it. A small hook listens
  natively for `animationend` and `animationcancel`, counting only the element's own named
  animation, because both events bubble from the text fade and the bob.
- Surprise: the drawing has empty space under the wheels, so the truck floated about 20 px above the
  road. The road is pulled up under it.
- Checked with Playwright 1.66.0 (outside the repo) against the dev server:
  - The opening's drive ends at 1.2 s and the layer leaves the DOM at about 1.55 s, without the
    2.5 s fallback.
  - It doesn't replay on reload. A click or key skips it, and the click lands on the layer.
  - Reduced motion means no layer and a parked logo; broken sessionStorage means no layer.
  - The truck is 190 px wide on a phone and 260 px on desktop, with no horizontal scroll.
  - No console errors.

## 2026-12-17: P0-8 phone view

- Below 1024 px the List view is now cards grouped by status: Blocked, At risk, Reassigned, then
  Ready collapsed to one row ("8 ready missions · Show"). Empty groups are left out. The grouping is
  a pure function, `missionGroups`, tested in Node.
- A card is a button with `aria-expanded`. Opening one selects that mission and shows the Why
  panel's reasons and trucks in place. Those parts moved to `WhyParts.tsx`, so the panel and the
  cards share one copy of the wording. Only the selected mission's card is open; tapping it again
  closes it and clears the selection.
- The separate Why panel isn't rendered below 1024 px. A mission picked in the Network view's fleet
  table switches to List with its card open and focused.
- Ready opens by itself while it holds the selected mission, so the open card is never hidden.
- After Assign the mission moves to Reassigned and its card is rendered again in that group; focus
  goes back to the card's button through a map of card buttons by mission id.
- Surprise: one `pnpm test` run failed once and then passed every time. A one-off property run with
  `numRuns: 20000` found it after 13,220 runs (seed 2143503465): when a truck has two missions with
  the same start and end, the suggestion's location depended on the order the night listed them
  in. The rule now breaks that tie by the higher mission id (`docs/rules.md`, suggestions step 1),
  with an example test that tries both orders. The same seed and a fresh one at 20,000 runs pass.
  Review then found the same order dependence in the next-mission check (two missions starting
  together). A fixed tie-break would still ignore one of them, so now every mission that starts at
  that time must be reachable. A new property shuffles a night's missions and trucks and checks
  every answer is the same; it failed within 4 runs on the order of R3 reasons, so `missionsOn` now
  returns a truck's missions in time order. All eight properties pass at 20,000 runs.
- Checked with Playwright 1.66.0 (outside the repo) at 390 and 1440 px, light: no horizontal
  scroll, focus stays on the M-112 card after Assign, Show and Hide on Ready, the Network jump, the
  table unchanged at 1440, and no console errors.

## 2026-12-17: P0-7 explain the night

- A first-time visitor now gets an intro note under the toolbar, counted from the night ("10
  driverless trucks, 5 terminals, 15 missions") with tonight's rain or "No rain is forecast
  tonight." Closing it is remembered in localStorage.
- New Network view: a schematic SVG of the five terminals, one line per lane labelled with its
  corridor and mission count (corridor D has two lanes, so the map shows "D · 2" and "D · 1"), with
  corridor A hatched when it rains. A corridors table and a fleet table carry every fact on the map.
  "How missions are judged" writes the rules with the margins from `margins.ts`; a test passes
  made-up margins and finds them in the text.
- Header, changed in plan review: one 52 px app bar (mark, name, night, rain pill, theme menu
  button) and a 48 px toolbar (one view switch, status chips, In rain legend). Chrome above the board
  at 800 px went from about 170 px to 102 px. The theme control is now a menu button with
  menuitemradio items instead of the segmented control from P0-6, to save width.
- Below 1024 px the switch offers List | Network; a Timeline choice shows the list and comes back
  when the window widens.
- Geist replaces Inter. Tabular numbers moved from the whole body to times, counts and durations,
  because they spaced out ids like M-112.
- Surprise: `pnpm add lucide-react@1.94.0` (published that day) quietly wrote a
  `minimumReleaseAgeExclude` entry to `pnpm-workspace.yaml` instead of failing. Reverted it and
  pinned 1.90.0; added to AGENTS.md gotchas.
- Surprise: in a flex container, the space between a text run and a following `<span>` collapses,
  so the timeline's rain label read "Corridor A21:00–03:00". Wrapping both in one span fixed it.
- Changed in review: closing the theme menu by clicking its button again, or with Tab, removed the
  focused item before anything took focus, so WebKit dropped focus to the page. Focus now moves to
  the button before the menu closes. The menu id comes from `useId`, and the rain switch is named
  "Rain on Corridor A" (a "·" can be read out as "middle dot"). A click on empty space still clears
  focus, as it does anywhere on the page.
- Checked with Playwright 1.66.0 (outside the repo) at 1440, 800 and 390 px in light and dark: no
  console errors, no page-wide horizontal scroll, theme menu keys (arrows, Home, End, Escape returns
  focus, Tab and outside click close).

## 2026-12-17: P0-6 the basic board

- `apps/web` shows the demo night judged by the real rules: a top bar with status counts and the
  rain switch, a timeline by truck (rain band, now line), a mission table sorted most urgent first,
  and a Why panel with every reason and up to 3 trucks to assign. Below 1024 px it is list only.
- Board state is plain functions in `apps/web/src/board/`: the rain switch, the assignments in order
  and the selection. The night is rebuilt each time by replaying the assignments through `assign()`.
  An assignment the night refuses (for example M-101 → T-004 once it rains) is shown under
  "Couldn't apply" and kept, so it applies again if the rain goes off.
- All wording lives in `describe.ts`, one exhaustive switch per union (ADR 0002). Times are UTC.
- Changed in review: rain falls on a corridor, not a truck, so it is no longer shaded across whole
  truck rows (that put T-001's corridor C mission M-121 inside the rain). The rain window is drawn
  once in the timeline header, and only the bars on that corridor that overlap it get a diagonal
  hatch and "in rain" in their name. The hatch is the bar's text color at 15%; text on a stripe
  stays at 5.74:1 or better in both themes.
- Theme: System | Light | Dark radio group, decided in plan review over a single toggle button, so
  every option is visible and a click never looks like it did nothing.
- Surprise: top-level `await` in `main.tsx` failed typecheck because a file with no imports or
  exports is a script, and Oxlint rejects the usual `export {}`. `moduleDetection: "force"` in the
  web tsconfig fixed it.
- Surprise: jsx-a11y's `prefer-tag-over-role` turned `role="status"` into `<output>` and
  `role="group"` into a `<fieldset>`. The `<output>` keeps an explicit `aria-live="polite"`.
- Checked in headless Chrome over the DevTools protocol: Assign, the rain switch, Enter and Space
  on bars, the theme surviving a reload, and the polyfill loading only when `Temporal` is removed.
  Every text and UI color pair passes WCAG AA in both themes.
- Exported `corridorOf` from domain (for the rain band) and `demoNightSpan` from sim (for the
  timeline range and the night label), so the web app holds no dates or lane rules of its own.

## 2026-12-17: P0-5 the demo night

- Renamed the fictional terminals: Larkfield, Stonebridge, Willowmere, Pinecrest, Kettle Rock.
- `packages/sim` now holds one hand-written night, `demoNight({ rainOnCorridorA })`, in place of the
  `truckIds` placeholder. No statuses are stored: the tests run the domain rules and check the story.
  With rain on corridor A, 4 missions are blocked, 2 at risk and 1 reassigned; without rain, only
  M-112 is blocked, by its pass. Assigning M-112 to the idle T-014 makes T-014 late for M-106.
- Surprise: the P0-4 note that `toEqual` sees every `Temporal.Instant` as equal was wrong. Vitest
  5.1.2 compares Instants with `.equals` and Durations by ISO text, so `PT60M` is not `PT1H`. A test
  now pins that behaviour.
- Bug caught by the tests: the time helper puts anything from 12:00 on the first day, so passes that
  run out on Friday afternoon landed on Thursday and blocked most of the fleet. Pass times now name
  Friday, and `at()` parses with `Temporal.PlainTime` and throws for any time outside 18:00-06:00.

## 2026-12-16: P0-4 the rules

- `packages/domain` now answers three questions about one night: each mission's status (blocked, at
  risk, reassigned, ready), every reason for it, and up to 3 trucks that could take it. Pure
  functions; `now` is passed in. The spec with worked examples is in `docs/rules.md`.
- Reasons are a code plus facts, never sentences (ADR 0002).
- A mission whose lane has no corridor, or whose truck is unknown, is blocked with a reason
  (`lane-unknown`, `truck-unknown`), so bad data never shows as ready.
- `assign` refuses with a reason rather than moving a mission onto a truck that breaks R1-R3 or can't
  reach its next mission (`next-mission-unreachable`), and it accepts any qualifying truck, not only
  the top 3.
- Changed in plan review: a truck still on a mission when the blocked one starts is offered with a
  delay (free at that mission's end + 30), not skipped. Free time is never before `now`, so a
  suggestion never starts in the past; lanes work in both directions.
- Surprise: `"types": []` in the domain tsconfig didn't hide Node. `vitest.config.ts` and the tests
  import vitest, whose types load vite's, and those reference Node's (`/// <reference types="node">`).
  Domain code now has its own tsconfig without tests (`process` is an error there), and
  `tsconfig.test.json` checks the tests.
- Surprise: Vitest's `toEqual` sees every `Temporal.Instant` as equal (no own enumerable
  properties). Tests compare through JSON or `.toString()` instead. **Corrected in P0-5:** this was
  wrong. Vitest 5.1.2 compares Instants with `.equals` and Durations by ISO text;
  `temporal-equality.test.ts` pins it.
- The first random-night generator was almost all blocked: passes ran out too early and R3 fired
  everywhere. I measured how often each reason came up across 1000 nights, then weighted corridor A and
  later pass times. Rain-near is still rare (8 in 1000 nights) because risks are checked only when
  nothing blocks; its boundaries are covered by example tests.
- Code review found a real bug: a suggested truck's location came only from missions starting by
  the planned start. Once `now` was past it, a mission the truck ran in between was ignored, so the
  truck could be placed at the wrong terminal. Placement now repeats until the mission it follows
  stops changing, and a property checks every suggestion's location. Run against the old code, that
  property failed on the first try.
- Also from review: suggestions and assign now check that the truck can reach its next mission
  (TURNAROUND + REPOSITION when that mission starts at another terminal). Reassignments now keep the
  original truck, start and end instead of the previous truck, so the board can show how far a mission
  has moved, and moving it back clears it.
- Follow-up: bias the random nights toward rain near missions (rain-near is about 8 in 1000).

## 2026-12-16: P0-2c protect main

- Ruleset `protect-main` (id 29722770, no bypass actors) on the default branch: no deletion, no
  force-push, linear history, changes only through a pull request (0 approvals, squash only), and
  `checks`, `gitleaks` and `blocked-words` must pass with the branch up to date (strict).
- The three checks are pinned to the GitHub Actions app (integration_id 15368), so a status with the
  same name from another source doesn't count. Vercel's check is not required.
- Guard runs on pull requests only, so its checks never appear on `main`'s commits. I confirmed their
  names on PR #7's head commit instead. Required checks are evaluated on the PR head.
- Repo merge settings: squash only, squash title = PR title, squash message = the branch's commit
  messages (`COMMIT_MESSAGES`), branch deleted on merge.
- GitHub adds `require_extra_approval_for_unattributed_changes: true` by default; it only affects PRs
  Copilot opens under its own identity and does nothing with 0 approvals, so the file now includes it.
- Guard can't see a squash message edited in the merge dialog, so merges use the default message.
  Follow-up: #9 (Guard on pushes to main, ruleset drift check, PR title check).

## 2026-12-16: P0-2b guard

- `.github/workflows/guard.yml` runs gitleaks and a blocked-words check on every pull request. Its
  trigger includes `edited`, so changing the title or description re-runs it.
- gitleaks v8.30.1 is downloaded from the official release and checked against the sha256 in that
  release's `gitleaks_8.30.1_checksums.txt`. I also downloaded the tarball and checked it with
  `shasum -a 256 -c`. I didn't use `gitleaks-action`: v3 needs a license for organization repos and a
  token, and the plain binary is the same one used locally (Homebrew 8.30.1). Findings are `--redact`ed.
- `scripts/check-blocked-words.ts` runs directly under Node 26, which strips types. The root tsconfig
  sets `erasableSyntaxOnly` so typecheck rejects syntax Node can't strip.
- CI mode is chosen by `CI=true`, not by a flag, so CI can't end up in the mode that prints locations.
  CI prints counts only. Local mode prints `path:line` and `commit <short sha>`, never the word, so
  the list doesn't appear in terminal or agent output.
- `/code-review` found three real gaps in the first version, each now covered by a test written first:
  - It read only the final files, so a word added and later removed in the same PR passed. It now
    also checks every commit's added lines, and the paths each commit adds or renames to
    (`git log --name-status`).
  - It didn't check file names, and local mode printed paths as they are, which could show a word.
    Paths are now matched, and a matching path is counted, never printed.
  - Pre-push read the working tree, so uncommitted edits changed the result. It now reads the HEAD tree
    from git (`ls-tree` plus one `cat-file --batch` call): the commit you're on.
- An unreadable range, such as a missing `origin/main`, now fails with one line instead of a stack
  trace. `--range=` is accepted too.
- Known limits, written in AGENTS.md rather than handled: entries are trimmed substrings, matching is
  per line so a wrapped phrase is missed, and files with NUL bytes (including UTF-16) are skipped as
  binary.
- The list comes from the `BLOCKED_TERMS` secret in CI, and the check fails closed when it's missing
  or empty. Pull requests from forks get no secrets, so they fail too. That's fine for a one-person
  repo.
- The PR title, description and SHAs reach the script through `env:`, never `${{ }}` inside `run:`,
  so a title can't inject shell code.
- `pnpm-lock.yaml` is skipped, since its hashes can contain short words by chance. Binary files are
  skipped too.
- Tests run the real script in a temp git repo with made-up words. They build the environment from
  scratch (vitest itself runs with `CI=true` on GitHub), use a temp `HOME`, and pass a git identity
  with `-c` because CI has none.

## 2026-12-15: P0-2a CI

- The Claude Code hook tests (format on edit, Stop-hook checks) passed in a fresh session. Writing `.env`
  was already refused by the `Read` deny rule. Explicit `Edit(...)` denies were added anyway, to state
  the intent and to cover NotebookEdit, which `Read` denies don't block. Claude Code matches no
  path-scoped `Write(...)` rule; `Edit(...)` covers the Write tool.
- The six named `.env` patterns became `Read(**/.env*)` and `Edit(**/.env*)`, because `.gitignore`
  ignores every `.env.*` and a name like `.env.staging` had no rule. An allow rule can't override a
  deny, so a future template is named `env.example`, not `.env.example`.
- `.github/workflows/ci.yml` runs `format:check`, `lint`, `typecheck`, `test`, `knip` and the new root
  `build` (`pnpm -r --if-present build`) on every pull request and push to `main`. `build` is in CI so a
  broken Vite build can't merge.
- Every action is pinned to a full commit SHA, checked against the official release with `gh api`:
  `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `pnpm/action-setup` v6.1.1. pnpm's tag is
  annotated, so the tag object had to be dereferenced to its commit. Copying the tag object's SHA would
  have pinned the wrong thing.
- pnpm comes from `packageManager` via `pnpm/action-setup`, because Node 26 has no Corepack. That action
  caches the store. setup-node's `package-manager-cache` is off so the store isn't cached twice.
- The token is read-only (`contents: read`), and checkout doesn't keep it in `.git/config`.
- The concurrency group includes the workflow name. Groups are shared across workflows, so without it the
  guard workflow in PR B could cancel CI. Pull requests share one group per PR and cancel superseded
  runs. Pushes to `main` are grouped by commit SHA. A group holds only one pending run, and a newer
  pending run cancels the older one even with `cancel-in-progress: false`. With one group per branch,
  three quick pushes to `main` would have left the middle commit unchecked. `/code-review` caught this.
- The runner is pinned to `ubuntu-26.04`, the image behind `ubuntu-latest` today (runner-images README),
  so an OS change happens on purpose, in its own commit.
- No `LEFTHOOK` env in CI. `prepare` installs the git hooks there too, but CI never commits or pushes, so
  they never run, and CI installs exactly what we install locally. Also, in lefthook 2.3.3
  `LEFTHOOK=0` is read only by `lefthook run`, not by `lefthook install`.
- Vercel preview deploys failed on this PR. Install and build succeeded, but Vercel couldn't find the
  output. Root `vercel.json` now sets the install command, builds only `@fleet-preflight/web`, and
  points `outputDirectory` at `apps/web/dist`, so a deploy builds the same way CI does.

## 2026-12-15: P0-1 scaffold

- Set up the pnpm workspace (`apps/web`, `packages/domain`, `packages/sim`) with exact pins, Node 26,
  Oxlint (type-aware), Prettier, knip, Lefthook and Claude Code hooks.
- React Compiler uses the Babel path of `@vitejs/plugin-react` 6.3. The native path needs
  `oxc-transform-react >=0.152 <0.157`, but the current release is 0.163 and it is marked experimental.
  `@rolldown/plugin-babel` needs a non-optional `rolldown` peer, and `babel-plugin-react-compiler`
  depends on `@babel/types` 7, so `@babel/core` stays on 7.
- pnpm 12 holds back packages published less than a day ago. `vite@8.4.4` and `@babel/core@7.29.20`
  came out today, and pnpm quietly added 11 release-age exemptions to `pnpm-workspace.yaml`. I removed
  them all and used the newest versions that pass: `vite@8.4.3` and `@babel/core@7.29.19`. No exemptions
  are left.
- Pinned `rolldown@1.4.0` to match `vite@8.4.3`'s own `rolldown ~1.4.0`, so the lockfile has one copy.
  Upgrade `vite` and `rolldown` together.
- Build scripts: pnpm blocked only `lefthook`'s postinstall, which just runs `lefthook install`. The root
  `prepare` script does the same, so it is denied by name (`allowBuilds: lefthook: false`).
- Oxlint 1.98 runs the React Compiler lint rules natively, so `eslint-plugin-react-hooks` isn't needed.
  The gaps are recorded in ADR 0001. `rules-of-hooks` sits in Oxlint's `pedantic` category, so it is
  enabled by name.
- Packages export their TypeScript source directly (`"exports": { ".": "./src/index.ts" }`) with no build
  step; Vite and Vitest consume it. Revisit this when the simulator needs to run directly under Node.
- The Claude Stop hook skips the suite when a fingerprint (HEAD, diff, untracked files) stored in
  `.git/` after the last passing run hasn't changed. Diffing against `main` would have re-run the suite
  on every reply once a branch had commits.
- TypeScript targets `es2025` with the `esnext.temporal` lib. Node 26 runs Temporal natively; browsers
  will need a polyfill (see AGENTS.md Gotchas).
- ADR 0001 accepted.

## 2026-12-15

- Created the repo and a Supabase Free project (East US, us-east-1).
- Supabase settings: Data API on; automatic API access for new tables **off**, so every table
  opens only through a reviewed migration; RLS on new tables **on** as a safety net.
- Chose standard Postgres over the OrioleDB beta so storm-night measurements stay comparable
  to what most production systems run, and so local and hosted databases match.
- Found that `typescript-eslint` doesn't support TypeScript 7 yet; drafted ADR 0001 (Oxlint).
- Node 26 no longer ships Corepack; installed it with npm to get pnpm.
