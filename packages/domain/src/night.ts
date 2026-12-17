import type { TimeWindow } from "./time-window";

export type Terminal = "Larkfield" | "Stonebridge" | "Willowmere" | "Pinecrest" | "Kettle Rock";

/** A stretch of road. Weather is forecast per corridor. */
export type Corridor = "A" | "B" | "C" | "D" | "E";

export interface Truck {
  readonly id: string;
  readonly rainCleared: boolean;
  readonly passValidUntil: Temporal.Instant;
  readonly startTerminal: Terminal;
}

export interface Mission extends TimeWindow {
  readonly id: string;
  readonly truckId: string;
  readonly from: Terminal;
  readonly to: Terminal;
}

export interface RainWindow extends TimeWindow {
  readonly corridor: Corridor;
}

/** The corridor a lane runs over. A lane works in both directions. */
export interface LaneCorridor {
  readonly from: Terminal;
  readonly to: Terminal;
  readonly corridor: Corridor;
}

/**
 * Where and when a mission was planned before its first move tonight. Written on the first move and
 * never overwritten; removed when the mission is moved back to its original truck and time.
 */
export interface Reassignment {
  readonly missionId: string;
  readonly originalTruckId: string;
  readonly originalStart: Temporal.Instant;
  readonly originalEnd: Temporal.Instant;
}

/** Everything the rules know about one night. `now` is the injected clock. */
export interface Night {
  readonly now: Temporal.Instant;
  readonly trucks: readonly Truck[];
  readonly missions: readonly Mission[];
  readonly lanes: readonly LaneCorridor[];
  readonly rain: readonly RainWindow[];
  readonly reassignments: readonly Reassignment[];
}

/** The corridor of the lane between two terminals, in either direction. */
export function corridorOf(night: Night, from: Terminal, to: Terminal): Corridor | undefined {
  return night.lanes.find(
    (lane) => (lane.from === from && lane.to === to) || (lane.from === to && lane.to === from),
  )?.corridor;
}

export function truckOf(night: Night, truckId: string): Truck | undefined {
  return night.trucks.find((truck) => truck.id === truckId);
}

export function missionOf(night: Night, missionId: string): Mission | undefined {
  return night.missions.find((mission) => mission.id === missionId);
}

export function missionsOn(night: Night, truckId: string): readonly Mission[] {
  return night.missions.filter((mission) => mission.truckId === truckId);
}

/** True when the mission is on its original truck and window, as recorded by the reassignment. */
export function isAsPlanned(mission: Mission, record: Reassignment): boolean {
  return (
    mission.truckId === record.originalTruckId &&
    mission.start.equals(record.originalStart) &&
    mission.end.equals(record.originalEnd)
  );
}
