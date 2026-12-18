// Simulated weather radar for the real map: a seeded cloud of points along each rained corridor's
// roads, drawn as a heatmap. Pure and deterministic: the same rain, roads and seed always give the
// same points. The rain is simulated (docs/assumptions.md), so this is a picture of the forecast,
// not real weather.

import type { Corridor, RainWindow } from "@fleet-preflight/domain";
import type { LngLat } from "@fleet-preflight/sim";

import { lengthKm, pointAlong } from "./geometry";

/** One radar return. `weight` is 0 to 1, the heatmap's intensity. */
export interface RadarPoint {
  readonly lng: number;
  readonly lat: number;
  readonly weight: number;
}

/** A road the radar can follow: a lane's shape and its corridor. */
export interface CorridorRoad {
  readonly corridor: Corridor;
  readonly shape: readonly LngLat[];
}

/** The radar the board shows always uses this seed. */
export const RADAR_SEED = 20261217;

/** One rain cell per this many km of road. */
const CELL_SPACING_KM = 7;
const POINTS_PER_CELL = 12;
/** How far a cell's centre may sit from the road, and a point from its cell's centre, in km. */
const CELL_OFFSET_KM = 10;
const POINT_SPREAD_KM = 9;
/** The bound the tests check: no point is further than this from its road. */
export const MAX_DISTANCE_FROM_ROAD_KM = CELL_OFFSET_KM + POINT_SPREAD_KM;

const KM_PER_DEGREE_LAT = 111.32;

/** mulberry32: a small, fast, seeded generator of numbers in [0, 1). */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A point up to `km` away from `at` in a random direction, uniform over the disc. */
function scatter(at: LngLat, km: number, random: () => number): LngLat {
  const distance = km * Math.sqrt(random());
  const angle = 2 * Math.PI * random();
  const dLat = (distance * Math.sin(angle)) / KM_PER_DEGREE_LAT;
  const dLng =
    (distance * Math.cos(angle)) / (KM_PER_DEGREE_LAT * Math.cos((at.lat * Math.PI) / 180));
  return { lng: at.lng + dLng, lat: at.lat + dLat };
}

/**
 * Radar points for every rain window: rain cells spaced along the roads of the window's corridor,
 * each a cluster of points, heaviest at its centre. No rain gives no points.
 */
export function radarPoints(
  rain: readonly RainWindow[],
  roads: readonly CorridorRoad[],
  seed: number,
): readonly RadarPoint[] {
  const random = generator(seed);
  return rain.flatMap((window) =>
    roads
      .filter((road) => road.corridor === window.corridor && road.shape.length > 0)
      .flatMap((road) => {
        const cells = Math.max(1, Math.round(lengthKm(road.shape) / CELL_SPACING_KM));
        return Array.from({ length: cells }, (_, cell) => {
          const onRoad = pointAlong(road.shape, (cell + random()) / cells) ?? road.shape[0];
          const centre = scatter(onRoad ?? { lng: 0, lat: 0 }, CELL_OFFSET_KM, random);
          // Mostly light rain, now and then a heavy cell.
          const strength = 0.15 + 0.85 * random() ** 2;
          return Array.from({ length: POINTS_PER_CELL }, (): RadarPoint => {
            const spread = random();
            const point = scatter(centre, POINT_SPREAD_KM * spread, random);
            // Heavier towards the cell's centre.
            return { ...point, weight: strength * (1 - 0.7 * spread) };
          });
        }).flat();
      }),
  );
}

/** How far the drift carries the radar at most, in degrees of longitude (about 6 km). */
export const DRIFT_AMPLITUDE_DEG = 0.08;
/** One slow sway east and back, in milliseconds. */
const DRIFT_PERIOD_MS = 90_000;

/**
 * The radar `elapsedMs` into its drift: a slow sway east and back, as rain moves across the lake,
 * never more than DRIFT_AMPLITUDE_DEG from where it started. At 0 it is where it started.
 */
export function driftRadar(
  points: readonly RadarPoint[],
  elapsedMs: number,
): readonly RadarPoint[] {
  const shift = DRIFT_AMPLITUDE_DEG * Math.sin((2 * Math.PI * elapsedMs) / DRIFT_PERIOD_MS);
  return points.map((point) => ({ ...point, lng: point.lng + shift }));
}
