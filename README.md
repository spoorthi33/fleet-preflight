# Fleet Preflight

Driverless trucks are cleared for some conditions and not others. When rain moves onto a route at night, some of tonight's trips can no longer run as planned, and a dispatcher has to work out quickly which ones, why, and which other truck could take them.

Fleet Preflight is a dispatch board for that moment. For one simulated stormy night, it checks every trip against a few clear rules, marks each one ready, at risk or blocked, explains every "no" in plain words, and suggests trucks that could take over.

[![CI](https://github.com/spoorthi33/fleet-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/spoorthi33/fleet-preflight/actions/workflows/ci.yml)

Live site: <https://fleet-preflight.vercel.app>

![A 30-second tour: the board on a stormy night, four blocked trips and their reasons, rain switched off and on, assigning a takeover truck, and the network map with radar rain.](docs/images/tour.gif)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/board-1440-dark.png">
  <img src="docs/images/board-1440.png" alt="The board at 1440 px: trips on a timeline per truck, colored by status, with rain on corridor A and the selected trip's reasons and takeover trucks on the right.">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/board-390-dark.png">
  <img src="docs/images/board-390.png" width="300" alt="The board on a 390 px phone: trips grouped by status as cards, with the first blocked trip open to show why and which trucks could take it.">
</picture>

The five towns are real; company names, trucks, trips and data are fictional, and the rain is
simulated.

## What you can do

- Switch the Rain forecast off and on (rain on corridor A, 21:00–03:00), and watch trips change status.
- Open a trip to see why it got its status, in plain words.
- Give a blocked trip to one of the suggested trucks.
- Switch between Timeline, List and Network views.

## How it decides

In the app, a trip is called a mission, and a route is a lane; lanes are grouped into corridors A–E.

The night has five terminals and six routes around Lake Erie. Each truck has a rain clearance and an inspection pass that runs out at a set time. The numbers below are estimates,
listed in [docs/assumptions.md](docs/assumptions.md); the full rules with worked examples are in
[docs/rules.md](docs/rules.md).

A trip is blocked if any of these is true. Every reason that applies is shown, not just the first.

- Weather: rain is forecast on its corridor during the trip, and the truck isn't cleared for rain.
- Pass: the truck's pass runs out before the trip ends. Running out exactly at the end is fine.
- Turnaround: another trip on the same truck is less than 30 minutes before or after it.

If nothing blocks it, a trip is at risk if:

- rain on its corridor comes within 30 minutes of the trip, for a truck not cleared for rain; or
- the truck's pass runs out less than 60 minutes after the trip ends.

Status is the first that applies: blocked, then at risk, then reassigned (moved to another
truck or time tonight), then ready.

### Takeover suggestions

A trip that has already started (or finished) can't be moved, so it gets none. For any other trip,
every other truck is tried:

1. Find where the truck will be and when it's free: the end of its last trip before this one, plus 30
   minutes turnaround, or its start terminal and the current time.
2. If that isn't the trip's starting terminal, add 45 minutes to get there.
3. The trip starts at the later of its planned start and that time. The difference is the delay.
4. The moved trip must pass the weather, pass and turnaround rules on that truck, and the truck must
   still reach its next trip in time.

Trucks that pass are ranked by shortest delay, then the most pass time left after the trip, then truck
id. The board shows up to three. Assigning one moves the trip and records where it was planned, so it
shows as reassigned.

## How it works

The rules are pure functions with no I/O and no clock: the current time is part of the night's data.
A reason is data (a code and its facts), and the web app turns it into words
([ADR 0002](docs/decisions/0002-reasons-are-data.md)).

```mermaid
flowchart LR
  sim["packages/sim<br/>demoNight({ rainOnCorridorA })"] --> night["Night<br/>trucks, trips, routes, rain, now"]
  night --> rules["packages/domain<br/>evaluateNight · suggestTrucks · assign"]
  rules --> verdicts["Verdicts and reasons<br/>status + reason codes"]
  state["BoardState<br/>rain on/off, assigns, selected trip"] --> board
  verdicts --> board["apps/web board-state.ts<br/>deriveBoard: replays assigns,<br/>verdicts, suggestions"]
  board --> words["describe.ts · format.ts<br/>reasons to words"]
  words --> views["Views<br/>Timeline · List (table or phone cards) · Network<br/>Why panel"]
  views -- "Rain forecast switch, Assign, select" --> state
```

Every change (rain, an assign, a selection) updates `BoardState`. `deriveBoard` rebuilds the night from
it, replaying each assign through `assign`, so the board is always a function of that state.

## How it's built and checked

React 19, Vite, Tailwind CSS 4 and TypeScript, with the Temporal API for time, in a pnpm workspace,
deployed on Vercel.

- Tests: 300+ unit and property-based tests (Vitest and fast-check). Property tests run with a
  random seed and print it on failure.
- Browser tests: Playwright runs the production build in Chromium, at desktop and phone sizes,
  with every outside host blocked (the map gets a stub style) and no retries. They cover the opening
  screen, the night's counts, Assign, focus and scrolling across layouts, and the map: its labels,
  a theme switch and the fallback.
- Accessibility check: axe scans Timeline, List and Network in light and dark, at both sizes, with
  and without a mission open. Any moderate, serious or critical violation fails it.
- CI on every pull request: format, lint (Oxlint), typecheck, tests, unused code (knip), build,
  and the browser tests.
- Guard: secret scanning with gitleaks on every pull request.
- Ruleset on main: changes land only through a pull request, squash-merged, with CI and Guard
  passing on an up-to-date branch. No force pushes or deletion.
- Decisions: one note per decision someone could question, in [docs/decisions](docs/decisions).
- Dev log: what happened in each step, and what surprised me, in [docs/devlog.md](docs/devlog.md).

## Run it locally

Needs Node 26 and pnpm 12.29.0.

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm test
```

`pnpm tour` regenerates every image: the tour GIF (needs ffmpeg), the screenshots and the link
preview. `pnpm stills` does only the screenshots and the link preview.

All checks, as CI runs them:

```sh
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm knip && pnpm build
pnpm --filter @fleet-preflight/web exec playwright install chromium   # once
pnpm e2e
```

## Privacy

No cookies. Map tiles come from OpenFreeMap (no cookies). Vercel Speed Insights collects anonymous
page-speed numbers.

## License

[MIT](LICENSE)
