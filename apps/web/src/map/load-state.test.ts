import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { MapLoad, MapLoadEvent } from "./load-state";
import { INITIAL_MAP_LOAD, isStyleLoadError, nextMapLoad } from "./load-state";

// fast-check picks a random seed and prints { seed, path } on failure; pass them to fc.assert to replay.

const eventArbitrary = fc.constantFrom<MapLoadEvent>(
  { type: "no-webgl" },
  { type: "create-threw" },
  { type: "style-error" },
  { type: "timeout", attempt: 0 },
  { type: "timeout", attempt: 1 },
  { type: "loaded" },
  { type: "restyle" },
);

function run(events: readonly MapLoadEvent[]): MapLoad {
  return events.reduce(nextMapLoad, INITIAL_MAP_LOAD).load;
}

describe("nextMapLoad", () => {
  it("shows the real map once the style loads", () => {
    expect(run([{ type: "loaded" }])).toBe("ready");
  });

  it.each<MapLoadEvent>([
    { type: "no-webgl" },
    { type: "create-threw" },
    { type: "style-error" },
    { type: "timeout", attempt: 0 },
  ])("falls back on $type while loading", (event) => {
    expect(run([event])).toBe("fallback");
  });

  it("ignores a style error or timeout once the style has loaded", () => {
    expect(run([{ type: "loaded" }, { type: "style-error" }])).toBe("ready");
    expect(run([{ type: "loaded" }, { type: "timeout", attempt: 0 }])).toBe("ready");
  });

  it("falls back when the style for a new theme fails or doesn't load in time", () => {
    expect(run([{ type: "loaded" }, { type: "restyle" }, { type: "style-error" }])).toBe(
      "fallback",
    );
    expect(run([{ type: "loaded" }, { type: "restyle" }, { type: "timeout", attempt: 1 }])).toBe(
      "fallback",
    );
    expect(run([{ type: "loaded" }, { type: "restyle" }, { type: "loaded" }])).toBe("ready");
  });

  it("ignores the timer of a style that a theme switch replaced", () => {
    expect(run([{ type: "restyle" }, { type: "timeout", attempt: 0 }])).toBe("loading");
    expect(run([{ type: "restyle" }, { type: "timeout", attempt: 1 }])).toBe("fallback");
  });

  it("never leaves the fallback, whatever comes next", () => {
    fc.assert(
      fc.property(fc.array(eventArbitrary), (events) => {
        expect(run([{ type: "timeout", attempt: 0 }, ...events])).toBe("fallback");
      }),
    );
  });
});

describe("isStyleLoadError", () => {
  it("counts an error about no source or tile, while the style isn't loaded", () => {
    expect(isStyleLoadError({}, false)).toBe(true);
  });

  it("never counts a tile or source error, before or after the style loads", () => {
    for (const styleLoaded of [false, true]) {
      expect(isStyleLoadError({ sourceId: "openmaptiles" }, styleLoaded)).toBe(false);
      expect(isStyleLoadError({ source: {} }, styleLoaded)).toBe(false);
      expect(isStyleLoadError({ tile: {} }, styleLoaded)).toBe(false);
    }
  });

  it("doesn't count an error once the style has loaded", () => {
    expect(isStyleLoadError({}, true)).toBe(false);
  });
});
