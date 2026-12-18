import fc from "fast-check";
import type { LngLat } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import { boundsOf, distanceKm, lengthKm, pointAlong } from "./geometry";

// fast-check picks a random seed and prints { seed, path } on failure; pass them to fc.assert to replay.

const pointArbitrary = fc.record({
  lng: fc.double({ min: -82, max: -79, noNaN: true }),
  lat: fc.double({ min: 40, max: 43, noNaN: true }),
});
const lineArbitrary = fc.array(pointArbitrary, { minLength: 1, maxLength: 30 });

describe("distanceKm", () => {
  it("measures Cleveland to Pittsburgh at about 185 km in a straight line", () => {
    const km = distanceKm({ lng: -81.6944, lat: 41.4993 }, { lng: -79.9959, lat: 40.4406 });
    expect(km).toBeGreaterThan(180);
    expect(km).toBeLessThan(190);
  });
});

/** A drive-like line: a start near Lake Erie, then steps of at most 0.1° (about 11 km). */
const walkArbitrary = fc
  .tuple(
    pointArbitrary,
    fc.array(
      fc.tuple(
        fc.double({ min: -0.1, max: 0.1, noNaN: true }),
        fc.double({ min: -0.1, max: 0.1, noNaN: true }),
      ),
      { maxLength: 30 },
    ),
  )
  .map(([start, steps]) => {
    const line = [start];
    for (const [dLng, dLat] of steps) {
      const last = line.at(-1) ?? start;
      line.push({ lng: last.lng + dLng, lat: last.lat + dLat });
    }
    return line;
  });

const NOWHERE = { lng: 0, lat: 0 };

/** The line's length before and after `middle`, which lies on the segment where half is reached. */
function halves(line: readonly LngLat[], middle: LngLat): [number, number] {
  const half = lengthKm(line) / 2;
  let index = 1;
  while (index < line.length && lengthKm(line.slice(0, index + 1)) < half) {
    index += 1;
  }
  return [lengthKm([...line.slice(0, index), middle]), lengthKm([middle, ...line.slice(index)])];
}

describe("pointAlong", () => {
  it("starts at the first point and ends at the last", () => {
    fc.assert(
      fc.property(lineArbitrary, (line) => {
        expect(pointAlong(line, 0)).toEqual(line[0]);
        expect(distanceKm(pointAlong(line, 1) ?? NOWHERE, line.at(-1) ?? NOWHERE)).toBeLessThan(
          1e-6,
        );
      }),
    );
  });

  it("puts the halfway point half the length from each end, measured along the line", () => {
    fc.assert(
      fc.property(walkArbitrary, (line) => {
        const total = lengthKm(line);
        const [before, after] = halves(line, pointAlong(line, 0.5) ?? NOWHERE);
        // Within 20 m: a step is interpolated in degrees, while length is measured on the globe.
        expect(Math.abs(before - total / 2)).toBeLessThan(0.02);
        expect(Math.abs(after - total / 2)).toBeLessThan(0.02);
      }),
    );
  });

  it("finds the middle of a two-point line", () => {
    const middle = pointAlong(
      [
        { lng: -81, lat: 41 },
        { lng: -80, lat: 41 },
      ],
      0.5,
    );
    expect(middle?.lng).toBeCloseTo(-80.5, 6);
    expect(middle?.lat).toBeCloseTo(41, 6);
  });

  it("has no point on an empty line", () => {
    expect(pointAlong([], 0.5)).toBeUndefined();
  });
});

describe("boundsOf", () => {
  it("holds every point, with the padding on each side", () => {
    fc.assert(
      fc.property(lineArbitrary, fc.double({ min: 0, max: 2, noNaN: true }), (points, padding) => {
        const bounds = boundsOf(points, padding);
        expect(bounds).toBeDefined();
        for (const point of points) {
          expect(point.lng).toBeGreaterThanOrEqual((bounds?.west ?? 0) + padding - 1e-9);
          expect(point.lng).toBeLessThanOrEqual((bounds?.east ?? 0) - padding + 1e-9);
          expect(point.lat).toBeGreaterThanOrEqual((bounds?.south ?? 0) + padding - 1e-9);
          expect(point.lat).toBeLessThanOrEqual((bounds?.north ?? 0) - padding + 1e-9);
        }
      }),
    );
  });

  it("has no bounds for no points", () => {
    expect(boundsOf([], 1)).toBeUndefined();
  });
});
