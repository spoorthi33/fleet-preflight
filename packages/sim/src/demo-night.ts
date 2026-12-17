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
  Truck,
} from "@fleet-preflight/domain";

/** "21:30" on the night of Thu 2026-12-17, UTC. Times before 12:00 fall on Fri 12-18. */
function at(time: string): Temporal.Instant {
  const day = time < "12:00" ? "18" : "17";
  return Temporal.Instant.from(`2026-12-${day}T${time}:00Z`);
}

/** Every pass runs out on Fri 12-18, some of them after noon, so `at` can't place them. */
function truck(
  id: string,
  rainCleared: boolean,
  passValidUntilFriday: string,
  startTerminal: Terminal,
): Truck {
  const passValidUntil = Temporal.Instant.from(`2026-12-18T${passValidUntilFriday}:00Z`);
  return { id, rainCleared, passValidUntil, startTerminal };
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
    truck("T-001", false, "14:00", "Larkfield"),
    truck("T-003", false, "12:00", "Kettle Rock"),
    truck("T-004", false, "13:00", "Willowmere"),
    // Pass runs out at 00:30, mid-way through M-112.
    truck("T-005", false, "00:30", "Stonebridge"),
    // Pass runs out 40 minutes after M-120 ends.
    truck("T-007", false, "02:40", "Kettle Rock"),
    // Pass too short for M-114, which was moved to T-009 before 20:40.
    truck("T-008", false, "01:00", "Pinecrest"),
    truck("T-009", false, "15:00", "Willowmere"),
    truck("T-010", true, "10:00", "Willowmere"),
    truck("T-011", true, "09:00", "Pinecrest"),
    // The idle spare: rain-cleared, longest pass, no missions.
    truck("T-014", true, "18:00", "Larkfield"),
  ];
}

function missions(): Mission[] {
  return [
    mission("M-101", "T-005", "Stonebridge", "Larkfield", "18:00", "20:00"),
    mission("M-104", "T-008", "Pinecrest", "Kettle Rock", "18:30", "21:00"),
    mission("M-106", "T-001", "Larkfield", "Stonebridge", "22:00", "01:00"),
    mission("M-109", "T-003", "Larkfield", "Stonebridge", "03:15", "05:45"),
    mission("M-112", "T-005", "Larkfield", "Stonebridge", "21:30", "01:30"),
    mission("M-114", "T-009", "Willowmere", "Pinecrest", "23:00", "03:00"),
    mission("M-115", "T-003", "Kettle Rock", "Stonebridge", "19:00", "22:00"),
    mission("M-116", "T-003", "Stonebridge", "Larkfield", "23:30", "02:30"),
    mission("M-118", "T-004", "Willowmere", "Larkfield", "19:00", "21:30"),
    mission("M-119", "T-010", "Willowmere", "Larkfield", "19:30", "22:00"),
    mission("M-120", "T-007", "Kettle Rock", "Pinecrest", "22:00", "02:00"),
    mission("M-121", "T-001", "Stonebridge", "Kettle Rock", "02:00", "04:30"),
    mission("M-123", "T-011", "Willowmere", "Kettle Rock", "23:30", "02:00"),
    mission("M-125", "T-011", "Pinecrest", "Willowmere", "18:30", "20:30"),
    mission("M-127", "T-004", "Larkfield", "Stonebridge", "02:00", "05:00"),
  ];
}

function lanes(): LaneCorridor[] {
  return [
    { from: "Larkfield", to: "Stonebridge", corridor: "A" },
    { from: "Willowmere", to: "Pinecrest", corridor: "B" },
    { from: "Stonebridge", to: "Kettle Rock", corridor: "C" },
    { from: "Kettle Rock", to: "Pinecrest", corridor: "D" },
    { from: "Kettle Rock", to: "Willowmere", corridor: "D" },
    { from: "Willowmere", to: "Larkfield", corridor: "E" },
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
