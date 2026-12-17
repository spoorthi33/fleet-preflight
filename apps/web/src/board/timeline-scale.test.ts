import { demoNightSpan } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import { placeOnTrack, timelineSpan, wholeHours, xPercent } from "./timeline-scale";

const instant = (iso: string) => Temporal.Instant.from(iso);
const between = (start: string, end: string) => ({ start: instant(start), end: instant(end) });

describe("xPercent over 18:00-06:00", () => {
  it.each([
    ["2026-12-17T18:00:00Z", 0],
    ["2026-12-18T00:00:00Z", 50],
    ["2026-12-18T06:00:00Z", 100],
    ["2026-12-17T21:00:00Z", 25],
  ])("puts %s at %d%%", (time, percent) => {
    expect(xPercent(instant(time), demoNightSpan)).toBe(percent);
  });

  it("puts now, 20:40, at 160 of 720 minutes", () => {
    expect(xPercent(instant("2026-12-17T20:40:00Z"), demoNightSpan)).toBeCloseTo((160 / 720) * 100);
  });

  it("clamps times outside the night to the edges", () => {
    expect(xPercent(instant("2026-12-17T17:00:00Z"), demoNightSpan)).toBe(0);
    expect(xPercent(instant("2026-12-18T09:00:00Z"), demoNightSpan)).toBe(100);
  });
});

describe("placeOnTrack", () => {
  it("places M-112, 21:30-01:30, from 29.2% for a third of the track", () => {
    const place = placeOnTrack(
      { start: instant("2026-12-17T21:30:00Z"), end: instant("2026-12-18T01:30:00Z") },
      demoNightSpan,
    );
    expect(place.left).toBeCloseTo((210 / 720) * 100);
    expect(place.width).toBeCloseTo((240 / 720) * 100);
  });

  it("cuts a window that runs past the night at the edge", () => {
    const place = placeOnTrack(
      { start: instant("2026-12-18T05:00:00Z"), end: instant("2026-12-18T08:00:00Z") },
      demoNightSpan,
    );
    expect(place.left + place.width).toBe(100);
  });
});

describe("wholeHours", () => {
  it("lists 13 hours from 18:00 to 06:00", () => {
    const hours = wholeHours(demoNightSpan);
    expect(hours).toHaveLength(13);
    expect(hours[0]).toEqual(demoNightSpan.start);
    expect(hours.at(-1)).toEqual(demoNightSpan.end);
  });

  it("starts at the next whole hour", () => {
    const hours = wholeHours({
      start: instant("2026-12-17T18:20:00Z"),
      end: instant("2026-12-17T20:10:00Z"),
    });
    expect(hours.map((hour) => hour.toString())).toEqual([
      "2026-12-17T19:00:00Z",
      "2026-12-17T20:00:00Z",
    ]);
  });
});

describe("timelineSpan", () => {
  it("is the night when every mission fits inside it", () => {
    const span = timelineSpan(demoNightSpan, [
      between("2026-12-18T03:15:00Z", "2026-12-18T05:45:00Z"),
    ]);
    expect(span).toEqual(demoNightSpan);
  });

  it("grows to whole hours so a mission moved past 06:00 is drawn in full", () => {
    const moved = between("2026-12-18T04:30:00Z", "2026-12-18T07:00:00Z");
    const span = timelineSpan(demoNightSpan, [moved]);
    expect(span.end).toEqual(instant("2026-12-18T07:00:00Z"));
    const place = placeOnTrack(moved, span);
    expect(place.left + place.width).toBe(100);
    expect(place.width).toBeCloseTo((150 / 780) * 100);
  });

  it("rounds out to the hour on both sides", () => {
    const span = timelineSpan(demoNightSpan, [
      between("2026-12-17T17:20:00Z", "2026-12-17T19:00:00Z"),
      between("2026-12-18T05:00:00Z", "2026-12-18T06:10:00Z"),
    ]);
    expect(span).toEqual(between("2026-12-17T17:00:00Z", "2026-12-18T07:00:00Z"));
  });
});
