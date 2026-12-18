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

## Demo night (P0-5)

Invented for the board; not measured or based on any real fleet. Defined in
`packages/sim/src/demo-night.ts`.

- Night: Thu 2026-12-17, 18:00 to Fri 06:00 UTC, seen at 20:40 (`now`).
- Fleet: 10 trucks (T-001, T-003, T-004, T-005, T-007, T-008, T-009, T-010, T-011, T-014); 3 are
  rain-cleared. 15 missions.
- Terminals: 5, in real towns around Lake Erie: Cleveland, Erie, Canton, Youngstown, Pittsburgh.
- Corridors: 5, A to E. Lanes: A Cleveland-Erie (I-90 along the lake), B Canton-Youngstown,
  C Erie-Pittsburgh (I-79), D Pittsburgh-Youngstown and Pittsburgh-Canton, E Canton-Cleveland (I-77).
- The places are real, but drive times are simplified (see Simplifications), and the rain is
  simulated, not real weather.
- Forecast: with rain on, corridor A 21:00 to 03:00. With rain off, no rain anywhere.
- Network: each line is a lane, labelled with its corridor. Lanes run both ways. The board's Network
  view draws the same picture from the night's data, with tonight's mission counts and rain.

```mermaid
graph LR
  CLE[Cleveland] ---|A| ERI[Erie]
  CAN[Canton] ---|B| YNG[Youngstown]
  ERI ---|C| PIT[Pittsburgh]
  PIT ---|D| YNG
  PIT ---|D| CAN
  CAN ---|E| CLE
```

- Mission times, passes and flags were picked so the rules give the story the board needs (4 blocked
  with rain, 1 without); they are not rates or estimates.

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
