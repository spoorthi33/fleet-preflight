import { REPOSITION, TURNAROUND } from "./margins";
import type { Mission, Night, Terminal, Truck } from "./night";
import { missionsOn } from "./night";
import type { BlockingReason } from "./reason";
import type { TimeWindow } from "./time-window";
import { gapBetween, isShorterThan, latest, minutesBetween } from "./time-window";

/** Where a truck could run a mission, and why there. */
interface Placement {
  readonly window: TimeWindow;
  readonly delay: Temporal.Duration;
  readonly location: Terminal;
  readonly freeAt: Temporal.Instant;
  readonly repositioned: boolean;
}

/**
 * Missions on one truck in time order: start, then end, then id (character order). Picking the last
 * or the next by this order means the answer never depends on how the night lists its missions.
 */
function compareMissions(a: Mission, b: Mission): number {
  return (
    Temporal.Instant.compare(a.start, b.start) ||
    Temporal.Instant.compare(a.end, b.end) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** The truck's last mission, other than this one, that starts at or before `by`, even if still running. */
function lastStartedBy(
  night: Night,
  truckId: string,
  mission: Mission,
  by: Temporal.Instant,
): Mission | undefined {
  let last: Mission | undefined;
  for (const other of missionsOn(night, truckId)) {
    if (other.id === mission.id || Temporal.Instant.compare(other.start, by) > 0) {
      continue;
    }
    if (last === undefined || compareMissions(other, last) > 0) {
      last = other;
    }
  }
  return last;
}

/**
 * Suggestion steps 1-3: where the truck is and when it is free (never before `now`), any
 * reposition, and the mission window shifted to the earliest start. Does not check the rules.
 *
 * The truck's location comes from its last mission starting at or before the moved start. Moving
 * the start can bring in a later mission, so this repeats until that mission stops changing. It
 * ends: placed after mission P, the start is at least P's end + TURNAROUND, so the next lookup finds
 * P or a later mission, never an earlier one.
 */
export function placeOnTruck(night: Night, mission: Mission, truck: Truck): Placement {
  let after = lastStartedBy(night, truck.id, mission, mission.start);
  for (;;) {
    const location = after?.to ?? truck.startTerminal;
    const freeAt = after === undefined ? night.now : latest(night.now, after.end.add(TURNAROUND));
    const repositioned = location !== mission.from;
    const start = latest(mission.start, repositioned ? freeAt.add(REPOSITION) : freeAt);
    const next = lastStartedBy(night, truck.id, mission, start);
    if (next === after) {
      const delay = minutesBetween(mission.start, start);
      return {
        window: { start, end: mission.end.add(delay) },
        delay,
        location,
        freeAt,
        repositioned,
      };
    }
    after = next;
  }
}

const TO_ANOTHER_TERMINAL = TURNAROUND.add(REPOSITION);

/**
 * The other side of a new plan: the truck's next mission after the moved window must be reachable.
 * From the terminal where this mission ends, that needs TURNAROUND; from another terminal,
 * TURNAROUND + REPOSITION. Planned missions are not checked this way (R3 looks only at time).
 *
 * If several missions start together at that next time, every one is checked, in time order: the
 * truck must be able to reach whichever it runs, and the answer can't depend on the night's order.
 */
export function nextMissionBlocking(
  night: Night,
  mission: Mission,
  truckId: string,
  window: TimeWindow,
): BlockingReason[] {
  const later = missionsOn(night, truckId).filter(
    (other) => other.id !== mission.id && Temporal.Instant.compare(other.start, window.start) >= 0,
  );
  const first = later.reduce<Temporal.Instant | undefined>(
    (earliest, other) =>
      earliest === undefined || Temporal.Instant.compare(other.start, earliest) < 0
        ? other.start
        : earliest,
    undefined,
  );
  return later
    .filter((next) => first !== undefined && next.start.equals(first) && next.from !== mission.to)
    .toSorted(compareMissions)
    .flatMap((next): BlockingReason[] => {
      const gap = gapBetween(window, next);
      return isShorterThan(gap, TO_ANOTHER_TERMINAL)
        ? [
            {
              code: "next-mission-unreachable",
              nextMissionId: next.id,
              from: mission.to,
              to: next.from,
              gap,
            },
          ]
        : [];
    });
}
