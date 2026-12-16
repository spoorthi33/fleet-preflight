import { REPOSITION, TURNAROUND } from "./margins";
import type { Mission, Night, Terminal, Truck } from "./night";
import { missionsOn } from "./night";
import type { TimeWindow } from "./time-window";
import { latest, minutesBetween } from "./time-window";

/** Where a truck could run a mission, and why there. */
interface Placement {
  readonly window: TimeWindow;
  readonly delay: Temporal.Duration;
  readonly location: Terminal;
  readonly freeAt: Temporal.Instant;
  readonly repositioned: boolean;
}

/** The truck's last mission that starts at or before the mission's start, even if still running. */
function lastStartedBy(night: Night, truckId: string, mission: Mission): Mission | undefined {
  let last: Mission | undefined;
  for (const other of missionsOn(night, truckId)) {
    if (other.id === mission.id || Temporal.Instant.compare(other.start, mission.start) > 0) {
      continue;
    }
    if (
      last === undefined ||
      Temporal.Instant.compare(other.start, last.start) > 0 ||
      (Temporal.Instant.compare(other.start, last.start) === 0 &&
        Temporal.Instant.compare(other.end, last.end) > 0)
    ) {
      last = other;
    }
  }
  return last;
}

/**
 * Suggestion steps 1-3: where the truck is and when it is free (never before `now`), any
 * reposition, and the mission window shifted to the earliest start. Does not check the rules.
 */
export function placeOnTruck(night: Night, mission: Mission, truck: Truck): Placement {
  const previous = lastStartedBy(night, truck.id, mission);
  const location = previous?.to ?? truck.startTerminal;
  const freeAt =
    previous === undefined ? night.now : latest(night.now, previous.end.add(TURNAROUND));
  const repositioned = location !== mission.from;
  const ready = repositioned ? freeAt.add(REPOSITION) : freeAt;
  const start = latest(mission.start, ready);
  const delay = minutesBetween(mission.start, start);
  return {
    window: { start, end: mission.end.add(delay) },
    delay,
    location,
    freeAt,
    repositioned,
  };
}
