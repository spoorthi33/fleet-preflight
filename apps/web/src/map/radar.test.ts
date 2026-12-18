import type { Corridor, RainWindow } from "@fleet-preflight/domain";
import { demoNight } from "@fleet-preflight/sim";
import type { LngLat } from "@fleet-preflight/sim";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { distanceKm, lengthKm, pointAlong } from "./geometry";
import type { CorridorRoad } from "./radar";
import {
  driftRadar,
  DRIFT_AMPLITUDE_DEG,
  MAX_DISTANCE_FROM_ROAD_KM,
  RADAR_SEED,
  radarPoints,
} from "./radar";
import { roadShape } from "./road-shapes";

// fast-check picks a random seed and prints { seed, path } on failure; pass them to fc.assert to replay.

const rainy = demoNight({ rainOnCorridorA: true });
const dry = demoNight({ rainOnCorridorA: false });
const roads: CorridorRoad[] = rainy.lanes.map((lane) => ({
  corridor: lane.corridor,
  shape: roadShape(lane) ?? [],
}));

/** Points every 0.5 km along the road, so "how far from the road" is a quick minimum. */
const sampled = new Map<readonly LngLat[], readonly LngLat[]>();
function samplesOf(road: readonly LngLat[]): readonly LngLat[] {
  const known = sampled.get(road);
  if (known !== undefined) {
    return known;
  }
  const count = Math.max(2, Math.ceil(lengthKm(road) / 0.5));
  const samples = Array.from({ length: count + 1 }, (_, index) =>
    pointAlong(road, index / count),
  ).filter((each) => each !== undefined);
  sampled.set(road, samples);
  return samples;
}

/** The closest the point comes to the road, to within 0.25 km. */
function distanceFromRoadKm(point: LngLat, road: readonly LngLat[]): number {
  return Math.min(...samplesOf(road).map((on) => distanceKm(point, on)));
}

const windowArbitrary = fc.record({
  corridor: fc.constantFrom<Corridor>("A", "B", "C", "D", "E"),
  start: fc.constant(rainy.now),
  end: fc.constant(rainy.now.add({ hours: 2 })),
}) as fc.Arbitrary<RainWindow>;

describe("radarPoints", () => {
  it("gives the same points for the same rain, roads and seed", () => {
    fc.assert(
      fc.property(fc.array(windowArbitrary, { maxLength: 3 }), fc.integer(), (rain, seed) => {
        expect(radarPoints(rain, roads, seed)).toEqual(radarPoints(rain, roads, seed));
      }),
      { numRuns: 30 },
    );
  });

  it("gives no points without rain", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        expect(radarPoints([], roads, seed)).toEqual([]);
      }),
    );
    expect(radarPoints(dry.rain, roads, RADAR_SEED)).toEqual([]);
  });

  it("keeps every point near a road of the rained corridor, with a weight from 0 to 1", () => {
    fc.assert(
      fc.property(windowArbitrary, fc.integer(), (window, seed) => {
        const own = roads.filter((road) => road.corridor === window.corridor);
        for (const point of radarPoints([window], roads, seed)) {
          const nearest = Math.min(...own.map((road) => distanceFromRoadKm(point, road.shape)));
          expect(nearest).toBeLessThanOrEqual(MAX_DISTANCE_FROM_ROAD_KM + 0.5);
          expect(point.weight).toBeGreaterThanOrEqual(0);
          expect(point.weight).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 15 },
    );
  });

  it("covers route A only, with rain on, on the demo night", () => {
    const points = radarPoints(rainy.rain, roads, RADAR_SEED);
    expect(points.length).toBeGreaterThan(100);
    const roadA = roads.find((road) => road.corridor === "A")?.shape ?? [];
    expect(
      points.every((point) => distanceFromRoadKm(point, roadA) <= MAX_DISTANCE_FROM_ROAD_KM + 0.5),
    ).toBe(true);
  });

  it("gives different points for a different seed", () => {
    expect(radarPoints(rainy.rain, roads, 1)).not.toEqual(radarPoints(rainy.rain, roads, 2));
  });
});

describe("driftRadar", () => {
  const points = radarPoints(rainy.rain, roads, RADAR_SEED);

  it("starts where the radar is", () => {
    expect(driftRadar(points, 0)).toEqual(points);
  });

  it("never carries a point further than the amplitude, and keeps every weight", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10 * 60 * 60 * 1000 }), (elapsed) => {
        const drifted = driftRadar(points, elapsed);
        expect(drifted).toHaveLength(points.length);
        drifted.forEach((point, index) => {
          const before = points[index];
          expect(Math.abs(point.lng - (before?.lng ?? 0))).toBeLessThanOrEqual(
            DRIFT_AMPLITUDE_DEG + 1e-12,
          );
          expect(point.lat).toBe(before?.lat);
          expect(point.weight).toBe(before?.weight);
        });
      }),
      { numRuns: 50 },
    );
  });
});
