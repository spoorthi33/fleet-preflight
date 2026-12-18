// The fleet's network as the board shows it. Terminals, lanes, corridors and rain come from the
// night; only where each terminal sits on the schematic map is decided here.

import type {
  Corridor,
  LaneCorridor,
  Mission,
  Night,
  RainWindow,
  Terminal,
  Truck,
} from "@fleet-preflight/domain";
import { corridorOf } from "@fleet-preflight/domain";

import type { Board, MissionView } from "./board-state";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The map's drawing area, in SVG units. */
export const MAP_SIZE = { width: 400, height: 280 } as const;

/**
 * Where each terminal sits on the schematic map. Presentation only: a schematic, not to scale,
 * though each terminal sits roughly where its town is. A new terminal fails to compile until it has a place.
 */
export const TERMINAL_POSITIONS: Readonly<Record<Terminal, Point>> = {
  Cleveland: { x: 70, y: 50 },
  Erie: { x: 330, y: 50 },
  Youngstown: { x: 200, y: 140 },
  Canton: { x: 70, y: 230 },
  Pittsburgh: { x: 330, y: 230 },
};

/** One lane on the map. */
export interface NetworkLane {
  readonly lane: LaneCorridor;
  readonly fromAt: Point;
  readonly toAt: Point;
  /** Tonight's missions on this lane, in either direction. */
  readonly missions: number;
  /** Rain forecast on the lane's corridor. */
  readonly rain: readonly RainWindow[];
}

/** One corridor in the corridors table. */
export interface CorridorRow {
  readonly corridor: Corridor;
  /** Its lanes, each with its own count, as drawn on the map. */
  readonly lanes: readonly NetworkLane[];
  /** Tonight's missions on the corridor, over all its lanes. */
  readonly missions: number;
  readonly rain: readonly RainWindow[];
}

/** One truck in the fleet table. */
export interface FleetRow {
  readonly truck: Truck;
  /** By start time. */
  readonly missions: readonly MissionView[];
}

/** Every terminal the night names, in its lanes, trucks or missions, each once. */
export function terminalsOf(night: Night): readonly Terminal[] {
  const named = new Set<Terminal>();
  for (const lane of night.lanes) {
    named.add(lane.from).add(lane.to);
  }
  for (const truck of night.trucks) {
    named.add(truck.startTerminal);
  }
  for (const mission of night.missions) {
    named.add(mission.from).add(mission.to);
  }
  return [...named];
}

function isOnLane(mission: Mission, lane: LaneCorridor): boolean {
  return (
    (mission.from === lane.from && mission.to === lane.to) ||
    (mission.from === lane.to && mission.to === lane.from)
  );
}

function rainOn(night: Night, corridor: Corridor): readonly RainWindow[] {
  return night.rain.filter((window) => window.corridor === corridor);
}

/** Every lane in the night's order, placed on the map. */
export function networkLanes(night: Night): readonly NetworkLane[] {
  return night.lanes.map((lane) => ({
    lane,
    fromAt: TERMINAL_POSITIONS[lane.from],
    toAt: TERMINAL_POSITIONS[lane.to],
    missions: night.missions.filter((mission) => isOnLane(mission, lane)).length,
    rain: rainOn(night, lane.corridor),
  }));
}

/** One row per corridor in the lanes, A to E. */
export function corridorRows(night: Night): readonly CorridorRow[] {
  const corridors = [...new Set(night.lanes.map((lane) => lane.corridor))].toSorted();
  const lanes = networkLanes(night);
  return corridors.map((corridor) => ({
    corridor,
    lanes: lanes.filter((each) => each.lane.corridor === corridor),
    missions: night.missions.filter(
      (mission) => corridorOf(night, mission.from, mission.to) === corridor,
    ).length,
    rain: rainOn(night, corridor),
  }));
}

/** One row per truck, in the night's order, with its missions by start time. */
export function fleetRows(board: Board): readonly FleetRow[] {
  return board.night.trucks.map((truck) => ({
    truck,
    missions: board.missions
      .filter((view) => view.mission.truckId === truck.id)
      .toSorted((a, b) => Temporal.Instant.compare(a.mission.start, b.mission.start)),
  }));
}
