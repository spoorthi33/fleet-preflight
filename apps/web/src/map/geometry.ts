// Distances and points on the real map, in WGS 84 degrees. Plain functions, so they run in Node.

import type { LngLat } from "@fleet-preflight/sim";

const EARTH_RADIUS_KM = 6371;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: LngLat, b: LngLat): number {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Each point with the one after it. */
function segments(line: readonly LngLat[]): [LngLat, LngLat][] {
  return line.slice(1).map((to, index): [LngLat, LngLat] => [line[index] ?? to, to]);
}

/** The line's length in kilometres. */
export function lengthKm(line: readonly LngLat[]): number {
  return segments(line).reduce((total, [from, to]) => total + distanceKm(from, to), 0);
}

/**
 * The point `fraction` of the way along the line by distance: 0 is the start, 0.5 halfway, 1 the
 * end. Undefined for an empty line.
 */
export function pointAlong(line: readonly LngLat[], fraction: number): LngLat | undefined {
  const first = line[0];
  if (first === undefined) {
    return undefined;
  }
  const target = lengthKm(line) * Math.max(0, Math.min(1, fraction));
  let walked = 0;
  for (const [from, to] of segments(line)) {
    const step = distanceKm(from, to);
    if (walked + step >= target && step > 0) {
      const t = (target - walked) / step;
      return { lng: from.lng + (to.lng - from.lng) * t, lat: from.lat + (to.lat - from.lat) * t };
    }
    walked += step;
  }
  return line.at(-1) ?? first;
}

export interface Bounds {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

/** The smallest box holding every point, grown by `padding` degrees on each side. */
export function boundsOf(points: readonly LngLat[], padding: number): Bounds | undefined {
  if (points.length === 0) {
    return undefined;
  }
  const lngs = points.map((point) => point.lng);
  const lats = points.map((point) => point.lat);
  return {
    west: Math.min(...lngs) - padding,
    south: Math.min(...lats) - padding,
    east: Math.max(...lngs) + padding,
    north: Math.max(...lats) + padding,
  };
}
