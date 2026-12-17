// Test-only builders for one fictional night, 2026-12-16 18:00 to 12-17 06:00 UTC.

import type {
  Corridor,
  LaneCorridor,
  Mission,
  Night,
  RainWindow,
  Reassignment,
  Truck,
} from "./night";
import type { Verdict } from "./verdict";
import { evaluateMission } from "./verdict";

/** "21:30" on the night of 2026-12-16. Times before 12:00 fall on 12-17. */
export function at(time: string): Temporal.Instant {
  const day = time < "12:00" ? "17" : "16";
  return Temporal.Instant.from(`2026-12-${day}T${time}:00Z`);
}

/** Larkfield <-> Stonebridge runs over corridor A, as on the board. */
const LANES: readonly LaneCorridor[] = [
  { from: "Larkfield", to: "Stonebridge", corridor: "A" },
  { from: "Stonebridge", to: "Willowmere", corridor: "B" },
  { from: "Larkfield", to: "Pinecrest", corridor: "C" },
  { from: "Larkfield", to: "Willowmere", corridor: "D" },
];

/** Not rain-cleared, pass valid until 08:00, starts at Larkfield. */
export function truck(id: string, overrides: Partial<Truck> = {}): Truck {
  return {
    id,
    rainCleared: false,
    passValidUntil: at("08:00"),
    startTerminal: "Larkfield",
    ...overrides,
  };
}

/** Larkfield -> Stonebridge (corridor A) unless overridden. */
export function mission(
  id: string,
  truckId: string,
  start: string,
  end: string,
  overrides: Partial<Mission> = {},
): Mission {
  return {
    id,
    truckId,
    from: "Larkfield",
    to: "Stonebridge",
    start: at(start),
    end: at(end),
    ...overrides,
  };
}

/** A reassignment record: the mission was first planned on `truckId` from `start` to `end`. */
export function original(
  missionId: string,
  truckId: string,
  start: string,
  end: string,
): Reassignment {
  return { missionId, originalTruckId: truckId, originalStart: at(start), originalEnd: at(end) };
}

export function rain(corridor: Corridor, start: string, end: string): RainWindow {
  return { corridor, start: at(start), end: at(end) };
}

/** A night at 18:00 with the fixture lanes and nothing else, unless overridden. */
export function night(parts: Partial<Night> = {}): Night {
  return {
    now: at("18:00"),
    trucks: [],
    missions: [],
    lanes: LANES,
    rain: [],
    reassignments: [],
    ...parts,
  };
}

export function verdictOf(of: Night, missionId: string): Verdict {
  const result = evaluateMission(of, missionId);
  if (!result.ok) {
    throw new Error(`no verdict for ${missionId}: ${result.reason}`);
  }
  return result.verdict;
}

export function codes(reasons: readonly { readonly code: string }[]): string[] {
  return reasons.map((reason) => reason.code);
}

/** JSON form, so Temporal values compare by their ISO strings. */
export function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

/** Freezes every object and array inside, so any write throws (modules are strict). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) {
      deepFreeze(inner);
    }
  }
  return value;
}
