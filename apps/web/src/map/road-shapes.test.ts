import { readFileSync } from "node:fs";

import type { LngLat } from "@fleet-preflight/sim";
import { demoNight, TERMINAL_LOCATIONS } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import { terminalsOf } from "../board/network";
import { distanceKm } from "./geometry";
import { laneLine, roadShape } from "./road-shapes";

const nights = [demoNight({ rainOnCorridorA: true }), demoNight({ rainOnCorridorA: false })];

describe("road shapes", () => {
  it("has coordinates for every terminal in the demo night", () => {
    const terminals = new Set(nights.flatMap((night) => terminalsOf(night)));
    const placed = [...terminals].filter((terminal) => {
      const place = TERMINAL_LOCATIONS[terminal] as LngLat | undefined;
      return place !== undefined && Number.isFinite(place.lng) && Number.isFinite(place.lat);
    });
    expect(placed).toEqual([...terminals]);
  });

  const lanes = nights[0]?.lanes ?? [];

  it("covers the same lanes with rain on and off", () => {
    expect(nights[1]?.lanes).toEqual(lanes);
  });

  it.each(lanes.map((lane) => [`${lane.from}–${lane.to}`, lane] as const))(
    "has a shape for %s, starting and ending within 1 km of its terminals",
    (_, lane) => {
      const shape = roadShape(lane) ?? [];
      expect(shape.length).toBeGreaterThanOrEqual(2);
      const nowhere = { lng: 0, lat: 0 };
      expect(distanceKm(shape[0] ?? nowhere, TERMINAL_LOCATIONS[lane.from])).toBeLessThan(1);
      expect(distanceKm(shape.at(-1) ?? nowhere, TERMINAL_LOCATIONS[lane.to])).toBeLessThan(1);
    },
  );

  it.each(lanes.map((lane) => [`${lane.to}–${lane.from}`, lane] as const))(
    "finds the road for %s, stored the other way round, reversed",
    (_, lane) => {
      const reversed = { from: lane.to, to: lane.from };
      expect(roadShape(reversed)).toEqual(roadShape(lane)?.toReversed());
      expect(laneLine(reversed)).toEqual(roadShape(lane)?.toReversed());
    },
  );

  it("draws a lane with no fetched road as a straight line between its terminals", () => {
    const unfetched = { from: "Cleveland", to: "Pittsburgh" } as const;
    expect(roadShape(unfetched)).toBeUndefined();
    expect(laneLine(unfetched)).toEqual([
      TERMINAL_LOCATIONS.Cleveland,
      TERMINAL_LOCATIONS.Pittsburgh,
    ]);
  });

  it("draws a lane with a fetched road along that road", () => {
    for (const lane of lanes) {
      expect(laneLine(lane)).toBe(roadShape(lane));
    }
  });

  it("stays under 40 KB", () => {
    const bytes = readFileSync(new URL("road-shapes.json", import.meta.url)).byteLength;
    expect(bytes).toBeLessThan(40 * 1024);
  });
});
