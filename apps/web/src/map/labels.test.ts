import { demoNight } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import { mapSignature, mapSummary, rainLabels } from "./labels";

const rainy = demoNight({ rainOnCorridorA: true });
const dry = demoNight({ rainOnCorridorA: false });

describe("rainLabels", () => {
  it("names corridor A's rain window from the data, and nothing without rain", () => {
    expect(rainLabels(rainy)).toEqual(["Rain on A · 21:00–03:00"]);
    expect(rainLabels(dry)).toEqual([]);
  });

  it("follows the data, not a fixed string", () => {
    const later = {
      ...rainy,
      rain: [
        {
          corridor: "C" as const,
          start: rainy.now.add({ hours: 1 }),
          end: rainy.now.add({ hours: 3 }),
        },
      ],
    };
    expect(rainLabels(later)).toEqual(["Rain on C · 21:40–23:40"]);
  });
});

describe("mapSummary", () => {
  it("sums up the map, with the rain only when rain is on", () => {
    expect(mapSummary(rainy)).toBe(
      "Map of 5 terminals around Lake Erie joined by 6 routes on corridors A, B, C, D, E. " +
        "Rain on A 21:00–03:00. The corridors table lists every route, its missions tonight and any rain.",
    );
    expect(mapSummary(dry)).toBe(
      "Map of 5 terminals around Lake Erie joined by 6 routes on corridors A, B, C, D, E. " +
        "The corridors table lists every route, its missions tonight and any rain.",
    );
  });
});

describe("mapSignature", () => {
  it("is the same for two equal nights, though they are different objects", () => {
    expect(mapSignature(demoNight({ rainOnCorridorA: true }))).toBe(mapSignature(rainy));
  });

  it("changes with the rain and with tonight's count on a lane", () => {
    expect(mapSignature(dry)).not.toBe(mapSignature(rainy));
    const fewer = { ...rainy, missions: rainy.missions.filter((m) => m.id !== "M-101") };
    expect(mapSignature(fewer)).not.toBe(mapSignature(rainy));
  });

  it("ignores what the map doesn't draw, such as a truck's pass or the time now", () => {
    const later = {
      ...rainy,
      now: rainy.now.add({ minutes: 30 }),
      trucks: rainy.trucks.map((truck) => ({ ...truck, rainCleared: true })),
    };
    expect(mapSignature(later)).toBe(mapSignature(rainy));
  });
});
