// Words on and about the real map, from the night's data. Plain functions, so they run in Node.

import type { Night } from "@fleet-preflight/domain";

import { networkLanes, terminalsOf } from "../board/network";
import { formatWindow } from "../board/format";

/** "Rain on A · 21:00–03:00", one per rain window, in the night's order. Empty with no rain. */
export function rainLabels(night: Night): readonly string[] {
  return night.rain.map((window) => `Rain on ${window.corridor} · ${formatWindow(window)}`);
}

function corridorList(night: Night): string {
  const corridors = [...new Set(night.lanes.map((lane) => lane.corridor))].toSorted();
  return corridors.length === 1
    ? `corridor ${corridors.join("")}`
    : `corridors ${corridors.join(", ")}`;
}

/**
 * The map's accessible name: what it shows, in one sentence, and where the same facts are as text.
 * "Map of 5 terminals around Lake Erie joined by 6 routes on corridors A, B, C, D, E. Rain on A
 * 21:00–03:00. The corridors table lists every route, its missions tonight and any rain."
 */
export function mapSummary(night: Night): string {
  const terminals = terminalsOf(night).length;
  const routes = night.lanes.length;
  const rain = night.rain.map((window) => `Rain on ${window.corridor} ${formatWindow(window)}. `);
  return (
    `Map of ${terminals} ${terminals === 1 ? "terminal" : "terminals"} around Lake Erie joined by ` +
    `${routes} ${routes === 1 ? "route" : "routes"} on ${corridorList(night)}. ${rain.join("")}` +
    "The corridors table lists every route, its missions tonight and any rain."
  );
}

/**
 * Everything the real map draws from a night, as one string: terminals, lanes with tonight's counts,
 * and rain windows. Two nights with the same signature look the same on the map, so it is redrawn
 * only when this changes, not on every new night object (one per click on the board).
 */
export function mapSignature(night: Night): string {
  return JSON.stringify({
    terminals: terminalsOf(night),
    lanes: networkLanes(night).map((each) => [
      each.lane.from,
      each.lane.to,
      each.lane.corridor,
      each.missions,
    ]),
    rain: night.rain.map((window) => [
      window.corridor,
      window.start.toString(),
      window.end.toString(),
    ]),
  });
}
