import { describe, expect, it } from "vitest";

import type { LayerEvent, LayerState } from "./opening";
import {
  LAYER_START,
  OPENING_KEY,
  logoMotion,
  logoTruckMode,
  nextLayer,
  readOpeningSeen,
  saveOpeningSeen,
  shouldPlayOpening,
} from "./opening";

/** An in-memory sessionStorage; each method can be made to throw. */
function memoryStorage(fail: { get?: boolean; set?: boolean; remove?: boolean } = {}) {
  const items = new Map<string, string>();
  return {
    items,
    getItem(key: string) {
      if (fail.get) throw new Error("denied");
      return items.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (fail.set) throw new Error("denied");
      items.set(key, value);
    },
    removeItem(key: string) {
      if (fail.remove) throw new Error("denied");
      items.delete(key);
    },
  };
}

describe("shouldPlayOpening", () => {
  // Every combination: it plays only with motion allowed, working storage and not seen yet.
  const rows = [false, true].flatMap((reducedMotion) =>
    [false, true].flatMap((alreadySeen) =>
      [false, true].map((storageWorks) => ({ reducedMotion, alreadySeen, storageWorks })),
    ),
  );

  it.each(rows)("%o", (input) => {
    const expected = !input.reducedMotion && !input.alreadySeen && input.storageWorks;
    expect(shouldPlayOpening(input)).toBe(expected);
  });
});

describe("logoTruckMode", () => {
  it("is parked under reduced motion, with or without the opening", () => {
    expect(logoTruckMode({ reducedMotion: true, openingPlays: false })).toBe("parked");
    expect(logoTruckMode({ reducedMotion: true, openingPlays: true })).toBe("parked");
  });

  it("waits for the opening when it plays", () => {
    expect(logoTruckMode({ reducedMotion: false, openingPlays: true })).toBe("drive-after-opening");
  });

  it("drives right away when there is no opening", () => {
    expect(logoTruckMode({ reducedMotion: false, openingPlays: false })).toBe("drive-now");
  });
});

describe("logoMotion", () => {
  it("stays parked under reduced motion", () => {
    expect(logoMotion("parked", false)).toBe("parked");
    expect(logoMotion("parked", true)).toBe("parked");
  });

  it("drives at once when there is no opening", () => {
    expect(logoMotion("drive-now", false)).toBe("drive");
  });

  it("is hidden until the opening lets go, then drives", () => {
    expect(logoMotion("drive-after-opening", false)).toBe("hidden");
    expect(logoMotion("drive-after-opening", true)).toBe("drive");
  });
});

describe("readOpeningSeen and saveOpeningSeen", () => {
  it("reports working storage, not seen, on a new tab", () => {
    expect(readOpeningSeen(memoryStorage())).toEqual({ storageWorks: true, alreadySeen: false });
  });

  it("reports seen after a save", () => {
    const storage = memoryStorage();
    saveOpeningSeen(storage);
    expect(storage.items.get(OPENING_KEY)).toBe("seen");
    expect(readOpeningSeen(storage)).toEqual({ storageWorks: true, alreadySeen: true });
  });

  it("leaves no probe behind", () => {
    const storage = memoryStorage();
    readOpeningSeen(storage);
    expect([...storage.items.keys()]).toEqual([]);
  });

  it.each([
    ["reading", { get: true }],
    ["writing", { set: true }],
    ["removing", { remove: true }],
  ])("reports broken storage when %s throws", (_, fail) => {
    expect(readOpeningSeen(memoryStorage(fail))).toEqual({
      storageWorks: false,
      alreadySeen: false,
    });
  });

  it("reports broken storage when a write doesn't stick", () => {
    const storage = { ...memoryStorage(), setItem() {} };
    expect(readOpeningSeen(storage).storageWorks).toBe(false);
  });

  it("reports broken storage when there is none", () => {
    expect(readOpeningSeen(undefined)).toEqual({ storageWorks: false, alreadySeen: false });
  });

  it("ignores failures when saving", () => {
    expect(() => saveOpeningSeen(memoryStorage({ set: true }))).not.toThrow();
    expect(() => saveOpeningSeen(undefined)).not.toThrow();
  });
});

/** Runs the events from the start; returns whether the layer was removed and after which event. */
function run(events: readonly LayerEvent[]): {
  removedAt: number | undefined;
  state: LayerState;
} {
  let state = LAYER_START;
  for (const [index, event] of events.entries()) {
    const next = nextLayer(state, event);
    state = next.state;
    if (next.remove) {
      return { removedAt: index, state };
    }
  }
  return { removedAt: undefined, state };
}

describe("nextLayer", () => {
  it("leaves as soon as it is due when nobody is pressing", () => {
    expect(run(["due"]).removedAt).toBe(0);
  });

  it("skips on a click or a key", () => {
    expect(run(["click"]).removedAt).toBe(0);
    expect(run(["keydown"]).removedAt).toBe(0);
  });

  it("waits for the click of a press that started on it, then leaves", () => {
    const held = run(["pointerdown", "due"]);
    expect(held.removedAt).toBeUndefined();
    expect(held.state).toEqual({ pressing: true, due: true });
    expect(run(["pointerdown", "due", "click"]).removedAt).toBe(2);
  });

  it("leaves when the held press is cancelled", () => {
    expect(run(["pointerdown", "due", "pointercancel"]).removedAt).toBe(2);
  });

  it("stays after a cancelled press until it is due", () => {
    expect(run(["pointerdown", "pointercancel"]).removedAt).toBeUndefined();
    expect(run(["pointerdown", "pointercancel", "due"]).removedAt).toBe(2);
  });

  it("stops waiting for a click after the press timeout", () => {
    expect(run(["pointerdown", "due", "press-timeout"]).removedAt).toBe(2);
  });
});

describe("seen only once the opening finishes", () => {
  // App saves the key in onDone (ended, skipped or timed out), not when the layer mounts, so a tab
  // that loaded in the background and never finished it plays it again.
  it("plays again in a tab that mounted it but never finished it", () => {
    const storage = memoryStorage();
    expect(shouldPlayOpening({ reducedMotion: false, ...readOpeningSeen(storage) })).toBe(true);
    // Mounted, nothing saved yet: a reload still plays it.
    expect(shouldPlayOpening({ reducedMotion: false, ...readOpeningSeen(storage) })).toBe(true);
    // Finished: saved, and it doesn't play again in this tab.
    saveOpeningSeen(storage);
    expect(shouldPlayOpening({ reducedMotion: false, ...readOpeningSeen(storage) })).toBe(false);
  });
});
