# Mission rules

How `packages/domain` decides whether each mission tonight is ready, at risk, blocked or reassigned,
why, and which trucks could take a blocked one. The terminals are real towns; everything else here is fictional, and the numbers are estimates
listed in [assumptions.md](assumptions.md).

## Words

- **Terminal:** Cleveland, Erie, Canton, Youngstown, Pittsburgh.
- **Corridor:** a stretch of road, A to E. Weather is forecast per corridor.
- **Lane:** a route between two terminals. Each lane runs over one corridor, looked up in the night's
  data. A lane works in both directions: Erie → Cleveland uses the same corridor as Cleveland →
  Erie.
- **Truck:** id, whether it is cleared to drive in rain, the time its inspection pass runs out, and the
  terminal it starts the night at.
- **Mission:** id, truck, from-terminal, to-terminal, start and end.
- **Rain window:** a corridor and the hours it is forecast to rain there.
- **Night:** the current time (`now`, passed in, never read from a clock), the trucks, missions, lanes,
  rain windows and the reassignments made so far. A reassignment records where and when a mission was
  planned before its first move tonight: its original truck, start and end.

All times are UTC instants. Every time window is half-open, start included and end excluded, so two
windows that only touch (one ends at 23:00, the next starts at 23:00) do not overlap. The **gap** between
two windows is the time from the end of the earlier one to the start of the later one. It is 0 when they
touch and negative when they overlap.

## Margins

| Name        | Value  | Used by                                 |
| ----------- | ------ | --------------------------------------- |
| TURNAROUND  | 30 min | R3, suggestions and assign (both sides) |
| REPOSITION  | 45 min | suggestions and assign (both sides)     |
| RAIN_MARGIN | 30 min | R4a                                     |
| PASS_MARGIN | 60 min | R4b                                     |

## Rules

Every reason that applies is reported, not just the first. A reason is data (a code and its facts), not
a sentence ([ADR 0002](decisions/0002-reasons-are-data.md)).

The examples are all on the night of 2026-12-16. Times after midnight are on 12-17. Cleveland ↔ Erie
runs over corridor A.

### Blocked

**R1 weather (`rain-not-cleared`).** A rain window on the mission's corridor overlaps the mission and the
truck is not rain-cleared. One reason per overlapping rain window.

**R2 pass (`pass-expires-before-end`).** The truck's pass runs out before the mission ends. A pass that
runs out exactly at the end is still valid.

**R3 one job at a time (`turnaround-too-short`).** Another mission on the same truck is less than 30
minutes away from this one, before or after. Overlapping missions count. Exactly 30 minutes is fine.
Each mission of the pair gets a reason naming the other.

**Bad data (`lane-unknown`, `truck-unknown`).** The mission's lane has no corridor, or its truck is not in
the night's data. The mission is blocked rather than shown as ready.

**Worked example (R1 and R2).** Truck T1 is not rain-cleared and its pass is valid until 00:40. It has
mission M1, Cleveland → Erie (corridor A), 21:30 → 01:15. Rain on corridor A runs 21:00 → 03:00.

- R1: the rain [21:00, 03:00) and the mission [21:30, 01:15) overlap, because 21:00 is before 01:15 and
  21:30 is before 03:00. T1 is not rain-cleared, so this is a reason: `rain-not-cleared`, corridor A,
  rain 21:00-03:00.
- R2: the pass runs out at 00:40, 35 minutes before the 01:15 end, so this is a reason:
  `pass-expires-before-end`, 00:40, 01:15.
- R3: T1 has no other mission, so no reason.
- M1 is **blocked** with two reasons. The at-risk rules are not checked.

**R2 at the edge.** With the pass valid until 01:15 (exactly the end), R2 does not apply. Until 01:14, it
does.

**R3 at the edge.** Truck T3 has M3, 22:00 → 23:30. A second mission M4 starting at 23:59 has a gap of 29
minutes: both are blocked, M3's reason names M4 and M4's names M3. If M4 starts at 00:00, the gap is
exactly 30 minutes, and neither is blocked by R3.

### At risk

These are checked only when the mission is not blocked.

**R4a rain nearby (`rain-near`).** The truck is not rain-cleared and a rain window on the corridor is less
than 30 minutes away from the mission, before or after. A rain window that only touches the mission (gap 0) counts.

Example: a truck that is not rain-cleared has a mission on corridor A, 03:30 → 05:00. Rain on A ending at
03:00 is a 30 minute gap, which is not a risk. Rain ending at 03:01 is a 29 minute gap, so the mission is
at risk. For mission 21:30 → 01:15, rain starting at 01:15 only touches it: not R1, but at risk.

**R4b pass running out (`pass-expires-soon`).** The pass runs out less than 60 minutes after the mission
ends.

Example: mission ends 01:15. A pass valid until 02:14 (59 minutes later) makes it at risk; until 02:15,
it does not.

### Status

1. **Blocked** if there is any blocking reason.
2. Otherwise **at risk** if there is any risk reason.
3. Otherwise **reassigned** if the mission was moved tonight and its truck or window now differs from
   the original.
4. Otherwise **ready**.

## Suggestions

**A mission that has started can't be moved.** If its start is at or before `now` (exactly at `now`
counts), it is running or has finished. Suggestions then return no trucks and the reason
`mission-started`, with the mission's start and end and `now`, and assign refuses it the same way. Its
status doesn't change. Example: on the demo night, seen at 20:40, M-101 ran 18:00 → 20:00 and M-115
runs 19:00 → 22:00. The board says "Finished at 20:00, so it can't be moved." for M-101 and "Underway
since 19:00, so it can't be moved." for M-115, and shows no trucks for either.

For a mission that hasn't started, every other truck is tried in turn:

1. **Where is it and when is it free?** Take the truck's last mission that starts at or before the
   moved start (step 3), even if it is still running then. If several start together, take the one
   that ends last; if they also end together, the mission id that comes last in character order
   ("M-99" after "M-100"). The truck will be at that mission's `to` terminal and free at its end + 30
   minutes (TURNAROUND). With no such mission, the truck is at its start terminal and free from
   `now`. Free time is never earlier than `now`. Moving the start can bring in a mission the truck
   runs after the planned start, which changes where it is, so steps 1 to 3 repeat until that
   mission stops changing. Start with the missions up to the planned start.
2. **Reposition.** If that terminal is not the mission's `from`, add 45 minutes (REPOSITION).
3. **Earliest start** is the later of the mission's start and the free time (plus any reposition). The
   **delay** is earliest start minus the mission's start, and the whole mission window moves by it.
   Because free time is never before `now`, a suggestion never starts in the past.
4. **Check.** The truck is skipped if the moved window breaks R1, R2 or R3 on that truck. R3 also covers
   its next mission; the truck's other missions are never moved. The truck is also skipped if it could
   not reach its next mission (`next-mission-unreachable`): the first to start at or after the moved
   start, or every one of them if several start together. When one starts at a different terminal
   from this mission's `to`, it must start at least 30 + 45 minutes (TURNAROUND + REPOSITION) after
   this mission ends. At-risk reasons don't skip a truck; they are returned with the suggestion.

Suggestions and assign check that the truck can make it on both sides: step 2 adds the reposition before
the mission, and step 4 checks the way to the next one. They do this because they create new plans.
Missions already planned keep the R3 simplification: R3 looks only at time, not at where the truck is.

**Reachability example.** T6 is rain-cleared, starts at Cleveland, and has M6 Canton → Erie at 02:00.
M1 (Cleveland → Erie, 21:30 → 01:15) would end at Erie 45 minutes before M6. That passes R3, but the
truck needs until 01:15 + 30 + 45 = 02:30 to be at Canton, so T6 is skipped. If M6 started at 02:30,
T6 would qualify; if M6 started from Erie, 30 minutes would be enough.

Trucks are ranked by delay (shortest first), then pass margin (time from the moved end to the pass
running out, longest first), then truck id. At most 3 are returned. Each has the truck id, delay, new
start and end, risk reasons, and the facts that make it qualify: location, free time, whether it
repositions, whether it is rain-cleared, its pass time and pass margin.

**Worked example.** M1 from the example above is blocked on T1. `now` is 18:00.

- T2: rain-cleared, pass until 08:00, starts at Cleveland, no missions. Free from 18:00 at Cleveland (the
  mission's `from`), so the earliest start is 21:30: delay 0, pass margin 6 h 45 min.
- T3: rain-cleared, pass until 07:00, on mission Erie → Cleveland 20:00 → 21:45, still running at
  21:30. It will be at Cleveland, free at 22:15: delay 45 min, moved window 22:15 → 02:00, pass margin
  5 h. The gap to its 21:45 end is exactly 30 minutes, so R3 is fine.
- T4: rain-cleared, pass until 02:00, starts at Youngstown, no missions. Free 18:00 + 45 min reposition =
  18:45, so the earliest start is 21:30: delay 0, pass margin 45 min, at risk (`pass-expires-soon`).
- T5: not rain-cleared. The rain on corridor A overlaps, so R1 skips it.
- Ranked: T2 (delay 0, margin 6 h 45), T4 (delay 0, margin 45 min), T3 (delay 45 min).

If `now` were 22:00 instead, M1 would have started at 21:30, so it would get no trucks
(`mission-started`).

**Repeating step 1.** With `now` at 21:00, truck T9 (rain-cleared, starts at Youngstown) runs Youngstown →
Cleveland 21:40 → 22:20. Looking only up to M1's planned 21:30 start, T9 seems to be at Youngstown, free from
21:00, so with the 45 min reposition it could start at 21:45. But T9's 21:40 mission starts before then, so T9
will really be at Cleveland, free at 22:20 + 30 = 22:50, with no reposition: delay 1 h 20 min.

## Assign

`assign(night, missionId, truckId)` returns a new night. The input is never changed. The mission moves to
the truck, shifted by the same delay a suggestion would show. It works for any truck that qualifies, even
one outside the top 3. It refuses, as a value, when the mission is unknown, the mission has started
(`mission-started`, checked before the truck), the truck is unknown or is the mission's current truck, or
the move would break R1, R2 or R3 or leave the truck unable to reach its next
mission (`not-qualified`, with the reasons).

The first move records the mission's original truck, start and end. Later moves keep that record
unchanged, so the board can always show how far a mission has moved from its plan. Moving the mission
back to its original truck and time removes the record, and it is no longer reassigned. Delays in
suggestions are always measured from the mission's current window, not the original.

Example: assigning M1 to T3 gives a night where M1 is on T3, 22:15 → 02:00, recorded as originally on
T1, 21:30 → 01:15. M1's status is now **reassigned**. Assigning it next to T2 moves it to T2 at 22:15
(delay 0 from its current window), and the record still says T1, 21:30 → 01:15. If T1 and T3 were both
free and M1 went T1 → T3 → T1 without changing time, the record would be removed and M1 would be ready.

## Known limits

These are not intended and are tracked as issues.

- **Suggestions can depend on the clock.** A truck whose next mission starts just after the planned
  start can be skipped early in the night but offered later, once `now` plus its reposition passes
  that mission's start. Example: M1 is planned 21:30 → 01:15 and blocked on T1. T7 (rain-cleared,
  starts at Youngstown) has Q, Youngstown → Cleveland, 21:35 → 22:00. With `now` at 18:00, T7 can
  reach Cleveland by 18:45, so M1 stays at 21:30, overlaps Q, and R3 skips T7. With `now` at 21:00, the
  reposition puts the start at 21:45, after Q starts, so placement follows Q and T7 is offered at
  22:30 → 02:15 (delay 60 min). The intended rule is that each truck is offered at its first slot that
  fits, whenever you look: here 22:30 in both cases.
  [Issue #12](https://github.com/spoorthi33/fleet-preflight/issues/12).
- **Night data is not validated yet.** Two lane entries for the same terminals in opposite directions
  with different corridors are resolved by taking the first one, so weather can be checked on the wrong
  corridor. Duplicate truck or mission ids are resolved the same way. These belong in validation at the
  edge. [Issue #13](https://github.com/spoorthi33/fleet-preflight/issues/13).
