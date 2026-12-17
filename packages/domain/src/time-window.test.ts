import { describe, expect, it } from "vitest";

import { at } from "./night.fixture";
import { gapBetween, overlaps } from "./time-window";

function window(start: string, end: string) {
  return { start: at(start), end: at(end) };
}

describe("time windows", () => {
  it("overlaps when windows share a minute", () => {
    expect(overlaps(window("21:00", "22:01"), window("22:00", "23:00"))).toBe(true);
    expect(overlaps(window("22:00", "23:00"), window("21:00", "22:01"))).toBe(true);
  });

  it("touching windows do not overlap", () => {
    expect(overlaps(window("21:00", "22:00"), window("22:00", "23:00"))).toBe(false);
    expect(overlaps(window("22:00", "23:00"), window("21:00", "22:00"))).toBe(false);
  });

  it("gap is negative for overlap, 0 for touching", () => {
    expect(gapBetween(window("21:00", "22:30"), window("22:00", "23:00")).total("minutes")).toBe(
      -30,
    );
    expect(gapBetween(window("21:00", "22:00"), window("22:00", "23:00")).total("minutes")).toBe(0);
    expect(gapBetween(window("21:00", "22:00"), window("22:30", "23:00")).total("minutes")).toBe(
      30,
    );
    expect(gapBetween(window("22:30", "23:00"), window("21:00", "22:00")).total("minutes")).toBe(
      30,
    );
  });
});
