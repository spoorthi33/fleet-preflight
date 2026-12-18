// Each lane's road, as committed by scripts/fetch-road-shapes.ts (see ROAD-SHAPES.md). Imported only
// by the real map and tests, so the shapes load with the map's chunk, not the main bundle.

import type { LaneCorridor } from "@fleet-preflight/domain";
import type { LngLat } from "@fleet-preflight/sim";
import { TERMINAL_LOCATIONS } from "@fleet-preflight/sim";

import shapes from "./road-shapes.json";

/** The key a lane's shape is stored under: its terminals in the night's order. */
function laneKey(lane: Pick<LaneCorridor, "from" | "to">): string {
  return `${lane.from}|${lane.to}`;
}

const byKey: ReadonlyMap<string, readonly LngLat[]> = new Map(
  Object.entries(shapes as Record<string, readonly (readonly number[])[]>).map(([key, line]) => [
    key,
    line.map(([lng = 0, lat = 0]) => ({ lng, lat })),
  ]),
);

/** The lane's road from its `from` to its `to` terminal, or undefined if none was fetched. */
export function roadShape(lane: Pick<LaneCorridor, "from" | "to">): readonly LngLat[] | undefined {
  return byKey.get(laneKey(lane));
}

/**
 * The line the map draws for a lane, and puts its badge and radar on: its road, or a straight line
 * between its terminals if no road was fetched for it yet.
 */
export function laneLine(lane: Pick<LaneCorridor, "from" | "to">): readonly LngLat[] {
  return roadShape(lane) ?? [TERMINAL_LOCATIONS[lane.from], TERMINAL_LOCATIONS[lane.to]];
}
