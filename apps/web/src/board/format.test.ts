import { demoNightSpan } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import { formatDayTime, formatDuration, formatNightLine, formatTime, formatWindow } from "./format";

const instant = (iso: string) => Temporal.Instant.from(iso);
const minutes = (value: number) => Temporal.Duration.from({ minutes: value });

describe("formatTime", () => {
  it("writes HH:MM in UTC", () => {
    expect(formatTime(instant("2026-12-17T21:30:00Z"))).toBe("21:30");
    expect(formatTime(instant("2026-12-18T03:05:00Z"))).toBe("03:05");
    expect(formatTime(instant("2026-12-18T00:00:00Z"))).toBe("00:00");
  });

  it("ignores the offset the instant was written with", () => {
    expect(formatTime(instant("2026-12-17T22:30:00+01:00"))).toBe("21:30");
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0 min"],
    [45, "45 min"],
    [60, "1 h"],
    [75, "1 h 15 min"],
    [16 * 60 + 30, "16 h 30 min"],
    [-20, "20 min"],
  ])("writes %i minutes as %s", (value, text) => {
    expect(formatDuration(minutes(value))).toBe(text);
  });

  it("reads durations given in hours", () => {
    expect(formatDuration(Temporal.Duration.from({ hours: 4, minutes: 45 }))).toBe("4 h 45 min");
  });
});

describe("formatWindow and formatNightLine", () => {
  it("writes a window with an en dash", () => {
    expect(
      formatWindow({
        start: instant("2026-12-17T21:00:00Z"),
        end: instant("2026-12-18T03:00:00Z"),
      }),
    ).toBe("21:00–03:00");
  });

  const now = instant("2026-12-17T20:40:00Z");

  it("names the demo night with its hours on wide screens", () => {
    expect(formatNightLine(demoNightSpan, now, { hours: true })).toBe(
      "Thu 17 Dec · 18:00–06:00 UTC · now 20:40",
    );
  });

  it("leaves the hours out on narrow screens", () => {
    expect(formatNightLine(demoNightSpan, now, { hours: false })).toBe("Thu 17 Dec · now 20:40");
  });
});

describe("formatDayTime", () => {
  it("adds the weekday, so a time after the night isn't read as the evening before", () => {
    expect(formatDayTime(instant("2026-12-18T14:00:00Z"))).toBe("Fri 14:00");
    expect(formatDayTime(instant("2026-12-17T23:30:00Z"))).toBe("Thu 23:30");
  });
});
