// The hand-written demo night the board shows. Fictional fleet; see docs/assumptions.md.
// Every status and suggestion comes from the rules in @fleet-preflight/domain, not from this file.
// No randomness and no clock: the same input always gives the same night.

import type {
  LaneCorridor,
  Mission,
  Night,
  RainWindow,
  Reassignment,
  Terminal,
  TimeWindow,
  Truck,
} from "@fleet-preflight/domain";

const THURSDAY = Temporal.PlainDate.from("2026-12-17");
const FRIDAY = THURSDAY.add({ days: 1 });
const NIGHT_STARTS = Temporal.PlainTime.from("18:00");
const NIGHT_ENDS = Temporal.PlainTime.from("06:00");

function utc(date: Temporal.PlainDate, time: Temporal.PlainTime): Temporal.Instant {
  return date.toZonedDateTime({ timeZone: "UTC", plainTime: time }).toInstant();
}

/**
 * "21:30" on the demo night, UTC: 18:00 to 23:59 on Thu 12-17, 00:00 to 06:00 on Fri 12-18.
 * Throws for a time outside the night, which could only be put on the wrong day.
 */
export function at(time: string): Temporal.Instant {
  const clock = Temporal.PlainTime.from(time);
  const evening = Temporal.PlainTime.compare(clock, NIGHT_STARTS) >= 0;
  if (!evening && Temporal.PlainTime.compare(clock, NIGHT_ENDS) > 0) {
    throw new RangeError(`${time} is outside the demo night (18:00 to 06:00)`);
  }
  return utc(evening ? THURSDAY : FRIDAY, clock);
}

/** A time on Fri 12-18, UTC, for times that are not inside the night. */
function onFriday(time: string): Temporal.Instant {
  return utc(FRIDAY, Temporal.PlainTime.from(time));
}

/** Every pass runs out on Fri 12-18, some of them after the night ends. */
function truck(
  id: string,
  rainCleared: boolean,
  passValidUntilFriday: string,
  startTerminal: Terminal,
): Truck {
  return { id, rainCleared, passValidUntil: onFriday(passValidUntilFriday), startTerminal };
}

function mission(
  id: string,
  truckId: string,
  from: Terminal,
  to: Terminal,
  start: string,
  end: string,
): Mission {
  return { id, truckId, from, to, start: at(start), end: at(end) };
}

function trucks(): Truck[] {
  return [
    truck("T-001", false, "14:00", "Cleveland"),
    truck("T-003", false, "12:00", "Pittsburgh"),
    truck("T-004", false, "13:00", "Canton"),
    // Pass runs out at 00:30, mid-way through M-112.
    truck("T-005", false, "00:30", "Erie"),
    // Pass runs out 40 minutes after M-120 ends.
    truck("T-007", false, "02:40", "Pittsburgh"),
    // Pass too short for M-114, which was moved to T-009 before 20:40.
    truck("T-008", false, "01:00", "Youngstown"),
    truck("T-009", false, "15:00", "Canton"),
    truck("T-010", true, "10:00", "Canton"),
    truck("T-011", true, "09:00", "Youngstown"),
    // The idle spare: rain-cleared, longest pass, no missions.
    truck("T-014", true, "18:00", "Cleveland"),
  ];
}

function missions(): Mission[] {
  return [
    mission("M-101", "T-005", "Erie", "Cleveland", "18:00", "20:00"),
    mission("M-104", "T-008", "Youngstown", "Pittsburgh", "18:30", "21:00"),
    mission("M-106", "T-001", "Cleveland", "Erie", "22:00", "01:00"),
    mission("M-109", "T-003", "Cleveland", "Erie", "03:15", "05:45"),
    mission("M-112", "T-005", "Cleveland", "Erie", "21:30", "01:30"),
    mission("M-114", "T-009", "Canton", "Youngstown", "23:00", "03:00"),
    mission("M-115", "T-003", "Pittsburgh", "Erie", "19:00", "22:00"),
    mission("M-116", "T-003", "Erie", "Cleveland", "23:30", "02:30"),
    mission("M-118", "T-004", "Canton", "Cleveland", "19:00", "21:30"),
    mission("M-119", "T-010", "Canton", "Cleveland", "19:30", "22:00"),
    mission("M-120", "T-007", "Pittsburgh", "Youngstown", "22:00", "02:00"),
    mission("M-121", "T-001", "Erie", "Pittsburgh", "02:00", "04:30"),
    mission("M-123", "T-011", "Canton", "Pittsburgh", "23:30", "02:00"),
    mission("M-125", "T-011", "Youngstown", "Canton", "18:30", "20:30"),
    mission("M-127", "T-004", "Cleveland", "Erie", "02:00", "05:00"),
  ];
}

function lanes(): LaneCorridor[] {
  return [
    { from: "Cleveland", to: "Erie", corridor: "A" },
    { from: "Canton", to: "Youngstown", corridor: "B" },
    { from: "Erie", to: "Pittsburgh", corridor: "C" },
    { from: "Pittsburgh", to: "Youngstown", corridor: "D" },
    { from: "Pittsburgh", to: "Canton", corridor: "D" },
    { from: "Canton", to: "Cleveland", corridor: "E" },
  ];
}

function reassignments(): Reassignment[] {
  return [
    {
      missionId: "M-114",
      originalTruckId: "T-008",
      originalStart: at("23:00"),
      originalEnd: at("03:00"),
    },
  ];
}

/** The hours the demo night covers: Thu 2026-12-17 18:00 to Fri 06:00 UTC. */
export const demoNightSpan: TimeWindow = { start: at("18:00"), end: at("06:00") };

/** The demo night, Thu 2026-12-17 18:00 to Fri 06:00 UTC, seen at 20:40. */
export function demoNight({ rainOnCorridorA }: { readonly rainOnCorridorA: boolean }): Night {
  const rain: RainWindow[] = rainOnCorridorA
    ? [{ corridor: "A", start: at("21:00"), end: at("03:00") }]
    : [];
  return {
    now: at("20:40"),
    trucks: trucks(),
    missions: missions(),
    lanes: lanes(),
    rain,
    reassignments: reassignments(),
  };
}
