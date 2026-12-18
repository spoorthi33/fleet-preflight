import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { Position } from "./road-shapes";
import { distanceToSegment, parseOsrmRoute, roundLine, simplify, usesRoad } from "./road-shapes";

// fast-check picks a random seed and prints { seed, path } on failure; pass them to fc.assert to replay.

/** Lines around Lake Erie: 2 to 60 points, longitudes -82 to -79, latitudes 40 to 43. */
const lineArbitrary = fc.array(
  fc.tuple(
    fc.double({ min: -82, max: -79, noNaN: true }),
    fc.double({ min: 40, max: 43, noNaN: true }),
  ),
  { minLength: 2, maxLength: 60 },
);
const toleranceArbitrary = fc.double({ min: 0.0001, max: 0.05, noNaN: true });

function isSubsequence(part: readonly Position[], whole: readonly Position[]): boolean {
  let next = 0;
  for (const point of whole) {
    if (next < part.length && part[next] === point) {
      next += 1;
    }
  }
  return next === part.length;
}

describe("simplify", () => {
  it("keeps the first and last points and returns a subsequence of the input", () => {
    fc.assert(
      fc.property(lineArbitrary, toleranceArbitrary, (line, tolerance) => {
        const simple = simplify(line, tolerance);
        expect(simple[0]).toBe(line[0]);
        expect(simple.at(-1)).toBe(line.at(-1));
        expect(isSubsequence(simple, line)).toBe(true);
      }),
    );
  });

  it("leaves every dropped point within the tolerance of the segment that replaced it", () => {
    fc.assert(
      fc.property(lineArbitrary, toleranceArbitrary, (line, tolerance) => {
        const simple = simplify(line, tolerance);
        const meanLat = line.reduce((sum, [, lat]) => sum + lat, 0) / line.length;
        const scale = Math.cos((meanLat * Math.PI) / 180);
        const kept = simple.map((point) => line.findIndex((each) => each === point));
        for (let segment = 0; segment + 1 < kept.length; segment += 1) {
          const first = kept[segment] ?? 0;
          const last = kept[segment + 1] ?? 0;
          for (let index = first + 1; index < last; index += 1) {
            expect(distanceToSegment(line, index, first, last, scale)).toBeLessThanOrEqual(
              tolerance + 1e-12,
            );
          }
        }
      }),
    );
  });

  it("drops the middle of a straight line and keeps a corner", () => {
    const straight: Position[] = [
      [-81, 41],
      [-80.5, 41],
      [-80, 41],
    ];
    expect(simplify(straight, 0.001)).toEqual([straight[0], straight[2]]);
    const corner: Position[] = [
      [-81, 41],
      [-81, 42],
      [-80, 42],
    ];
    expect(simplify(corner, 0.001)).toEqual(corner);
  });
});

describe("roundLine", () => {
  it("rounds to the given decimals and drops points that became the same", () => {
    expect(
      roundLine(
        [
          [-81.123456, 41.654321],
          [-81.123459, 41.654324],
          [-81.2, 41.7],
        ],
        5,
      ),
    ).toEqual([
      [-81.12346, 41.65432],
      [-81.2, 41.7],
    ]);
  });
});

describe("usesRoad", () => {
  it("finds an interstate by its ref, however it is written, or by its name", () => {
    expect(usesRoad([{ name: "", ref: "I 90;US 20" }], "I-90")).toBe(true);
    expect(usesRoad([{ name: "I-79" }], "I-79")).toBe(true);
    expect(usesRoad([{ name: "Willow Freeway", ref: "I 77" }], "I-77")).toBe(true);
  });

  it("does not take one interstate for another", () => {
    expect(usesRoad([{ name: "", ref: "I 90" }], "I-9")).toBe(false);
    expect(usesRoad([{ name: "Parkway North", ref: "I 279" }], "I-79")).toBe(false);
    expect(usesRoad([], "I-77")).toBe(false);
  });
});

describe("parseOsrmRoute", () => {
  const route = {
    distance: 166_000,
    geometry: {
      coordinates: [
        [-81.69, 41.5],
        [-80.09, 42.13],
      ],
    },
    legs: [{ summary: "I 90", steps: [{ name: "", ref: "I 90" }, { name: "Peach Street" }] }],
    weight: 9000,
  };

  it("gives the first route of a good answer, with extra fields left out", () => {
    const parsed = parseOsrmRoute({ code: "Ok", routes: [route], waypoints: [] });
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.route.legs[0]?.steps).toHaveLength(2);
    expect(parsed.ok && "weight" in parsed.route).toBe(false);
  });

  it("says why when OSRM found no route", () => {
    expect(parseOsrmRoute({ code: "NoRoute", routes: [] })).toEqual({
      ok: false,
      reason: "no route (NoRoute)",
    });
    expect(parseOsrmRoute({ code: "Ok", routes: [] })).toEqual({
      ok: false,
      reason: "no route (Ok)",
    });
  });

  it.each([
    ["no legs", { code: "Ok", routes: [{ ...route, legs: undefined }] }],
    [
      "a step without a name",
      { code: "Ok", routes: [{ ...route, legs: [{ summary: "", steps: [{}] }] }] },
    ],
    [
      "a one-point line",
      { code: "Ok", routes: [{ ...route, geometry: { coordinates: [[-81, 41]] } }] },
    ],
    [
      "a position that isn't a pair",
      {
        code: "Ok",
        routes: [
          {
            ...route,
            geometry: {
              coordinates: [
                [-81, 41],
                ["x", 42],
              ],
            },
          },
        ],
      },
    ],
    ["not an object", "Too many requests"],
  ])("refuses %s as a clear reason, not a TypeError later", (_, body) => {
    const parsed = parseOsrmRoute(body);
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.reason).toMatch(/^not a route response: /);
  });
});
