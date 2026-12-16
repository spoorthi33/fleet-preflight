import type { TimeWindow } from "./time-window";

export type Terminal = "Northgate" | "Harbor" | "Ridgeway" | "Mesa" | "Cedar Point";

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

export interface Reassignment {
  readonly missionId: string;
  readonly previousTruckId: string;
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
export function corridorOf(_night: Night, _from: Terminal, _to: Terminal): Corridor | undefined {
  return undefined;
}
