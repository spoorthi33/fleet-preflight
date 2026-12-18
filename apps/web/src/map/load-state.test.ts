import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { MapLoad, MapLoadEvent } from "./load-state";
import {
  CHUNK_TIMEOUT_MS,
  INITIAL_MAP_LOAD,
  isStyleLoadError,
  MAP_LOAD_TIMEOUT_MS,
  nextMapLoad,
  timeoutFor,
} from "./load-state";

// fast-check picks a random seed and prints { seed, path } on failure; pass them to fc.assert to replay.

const eventArbitrary = fc.oneof(
  fc.constantFrom<MapLoadEvent>(
    { type: "no-webgl" },
    { type: "create-threw" },
    { type: "created" },
    { type: "style-error" },
    { type: "loaded" },
    { type: "restyle" },
  ),
  fc.nat({ max: 5 }).map((attempt): MapLoadEvent => ({ type: "timeout", attempt })),
);

function run(events: readonly MapLoadEvent[]): MapLoad {
  return events.reduce(nextMapLoad, INITIAL_MAP_LOAD).load;
}

const CREATED: MapLoadEvent = { type: "created" };

describe("nextMapLoad", () => {
  it("downloads, then loads the style, then shows the real map", () => {
    expect(run([])).toBe("downloading");
    expect(run([CREATED])).toBe("loading");
    expect(run([CREATED, { type: "loaded" }])).toBe("ready");
  });

  it("gives the download its own, longer limit, and the style 8 s from when the map is created", () => {
    expect(timeoutFor("downloading")).toBe(CHUNK_TIMEOUT_MS);
    expect(timeoutFor("loading")).toBe(MAP_LOAD_TIMEOUT_MS);
    expect(timeoutFor("ready")).toBeUndefined();
    expect(timeoutFor("fallback")).toBeUndefined();
    expect(CHUNK_TIMEOUT_MS).toBeGreaterThan(MAP_LOAD_TIMEOUT_MS);
  });

  it("falls back when the download runs past its limit", () => {
    expect(run([{ type: "timeout", attempt: 0 }])).toBe("fallback");
  });

  it("ignores the download's timer once the map is created", () => {
    expect(run([CREATED, { type: "timeout", attempt: 0 }])).toBe("loading");
    expect(run([CREATED, { type: "timeout", attempt: 1 }])).toBe("fallback");
  });

  it.each<MapLoadEvent>([{ type: "no-webgl" }, { type: "create-threw" }, { type: "style-error" }])(
    "falls back on $type while the style loads",
    (event) => {
      expect(run([CREATED, event])).toBe("fallback");
    },
  );

  it("ignores a style error or timeout once the style has loaded", () => {
    expect(run([CREATED, { type: "loaded" }, { type: "style-error" }])).toBe("ready");
    expect(run([CREATED, { type: "loaded" }, { type: "timeout", attempt: 1 }])).toBe("ready");
  });

  it("falls back when the style for a new theme fails or doesn't load in time", () => {
    const shown: MapLoadEvent[] = [CREATED, { type: "loaded" }, { type: "restyle" }];
    expect(run([...shown, { type: "style-error" }])).toBe("fallback");
    expect(run([...shown, { type: "timeout", attempt: 2 }])).toBe("fallback");
    expect(run([...shown, { type: "loaded" }])).toBe("ready");
  });

  it("ignores the timer of a style that a theme switch replaced", () => {
    expect(run([CREATED, { type: "restyle" }, { type: "timeout", attempt: 1 }])).toBe("loading");
    expect(run([CREATED, { type: "restyle" }, { type: "timeout", attempt: 2 }])).toBe("fallback");
  });

  it("keeps loading when StrictMode creates the map twice", () => {
    expect(run([CREATED, CREATED])).toBe("loading");
    expect(run([CREATED, CREATED, { type: "loaded" }])).toBe("ready");
  });

  it("never leaves the fallback, whatever comes next", () => {
    fc.assert(
      fc.property(fc.array(eventArbitrary), (events) => {
        expect(run([{ type: "create-threw" }, ...events])).toBe("fallback");
      }),
    );
  });
});

const STYLE = "https://tiles.openfreemap.org/styles/positron";

/** MapLibre's AJAXError: status 0 when the request was blocked or never answered. */
function failed(url: string, status = 0) {
  return { error: { status, url, message: "Failed" } };
}

describe("isStyleLoadError", () => {
  it("counts the style request itself failing, blocked or with an HTTP error", () => {
    expect(isStyleLoadError(failed(STYLE), STYLE, false)).toBe(true);
    expect(isStyleLoadError(failed(STYLE, 503), STYLE, false)).toBe(true);
    expect(isStyleLoadError(failed(`${STYLE}?v=2`), STYLE, false)).toBe(true);
  });

  it("doesn't count a sprite, glyph or other request failing before the style loads", () => {
    for (const url of [
      "https://tiles.openfreemap.org/sprites/ofm_f384/ofm.json",
      "https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf",
      "https://tiles.openfreemap.org/styles/dark",
      "https://tiles.openfreemap.org/planet",
    ]) {
      expect(isStyleLoadError(failed(url), STYLE, false)).toBe(false);
    }
  });

  it("doesn't count an error without a URL; the timer catches a style that never finishes", () => {
    expect(isStyleLoadError({}, STYLE, false)).toBe(false);
    expect(isStyleLoadError({ error: new Error("bad style") }, STYLE, false)).toBe(false);
  });

  it("never counts a tile or source error, before or after the style loads", () => {
    for (const styleLoaded of [false, true]) {
      expect(
        isStyleLoadError({ ...failed(STYLE), sourceId: "openmaptiles" }, STYLE, styleLoaded),
      ).toBe(false);
      expect(isStyleLoadError({ ...failed(STYLE), source: {} }, STYLE, styleLoaded)).toBe(false);
      expect(isStyleLoadError({ ...failed(STYLE), tile: {} }, STYLE, styleLoaded)).toBe(false);
    }
  });

  it("doesn't count anything once the style has loaded", () => {
    expect(isStyleLoadError(failed(STYLE), STYLE, true)).toBe(false);
  });
});
