# Assumptions

Everything in this file is invented or estimated, and labeled with its basis.
Filled in during task P0-3 (spec session). All names are fictional.

## Fleet

- Trucks: 200 (TBD)
- Terminals: 4, in real cities (TBD)
- Hardware generations: TBD
- Software releases and the conditions each is approved for (night, rain, fog, wind, lanes): TBD

## Rules

- Observer requirement by truck maker: TBD
- Inspection pass validity: 24 hours. Basis: the CVSA Enhanced CMV Inspection Program for
  automated trucks honors a passed inspection for 24 hours.
- Turnaround target at a terminal: 30 minutes (TURNAROUND). Estimate.
- Reposition time between any two terminals: 45 minutes (REPOSITION), flat. Estimate.
- Rain margin: rain less than 30 minutes before or after a mission puts it at risk (RAIN_MARGIN).
  Estimate.
- Pass margin: a pass running out less than 60 minutes after a mission ends puts it at risk
  (PASS_MARGIN). Estimate.
- The four margins live in `packages/domain/src/margins.ts`. The rules are in [rules.md](rules.md).

## Simplifications (P0-4)

- One time zone: all times are UTC.
- Reposition is a flat 45 minutes between any two terminals, whatever the distance.
- R3 (one job at a time) looks only at time, not at where the truck is.
- Rain is the only weather the rules check for now.

## Rates

- Position updates: every 30 seconds (normal mode) and every 2 seconds (fast mode).
  Basis: standard fleet trackers report every 30 to 120 seconds; some collect every 1 to 3 seconds.
- Dispatchers on shift: TBD

## Weather

- Conditions modeled: clear, rain, fog, high wind (TBD)
- How a forecast change reaches the system: TBD
