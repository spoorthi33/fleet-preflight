import { describe, expect, it } from "vitest";

import type { RainWindow } from "./night";
import { at, codes, mission, night, plain, rain, truck, verdictOf } from "./night.fixture";

function verdictWith(rainWindows: RainWindow[], options: { rainCleared?: boolean } = {}) {
  return verdictOf(
    night({
      trucks: [truck("T1", { rainCleared: options.rainCleared ?? false })],
      missions: [mission("M1", "T1", "21:30", "01:15")],
      rain: rainWindows,
    }),
    "M1",
  );
}

/** Mission 03:30 -> 05:00 on corridor A, for R4a. */
function lateVerdictWith(rainWindows: RainWindow[]) {
  return verdictOf(
    night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "03:30", "05:00")],
      rain: rainWindows,
    }),
    "M1",
  );
}

describe("R1 weather", () => {
  it("blocks when rain overlaps the mission and the truck is not rain-cleared", () => {
    const verdict = verdictWith([rain("A", "21:00", "03:00")]);
    expect(verdict.status).toBe("blocked");
    expect(plain(verdict.blocking)).toEqual(
      plain([
        { code: "rain-not-cleared", corridor: "A", rain: { start: at("21:00"), end: at("03:00") } },
      ]),
    );
  });

  it("does not block when rain only touches the mission", () => {
    expect(codes(verdictWith([rain("A", "01:15", "02:00")]).blocking)).toEqual([]);
    expect(codes(verdictWith([rain("A", "20:00", "21:30")]).blocking)).toEqual([]);
  });

  it("does not apply to a rain-cleared truck", () => {
    const verdict = verdictWith([rain("A", "21:00", "03:00")], { rainCleared: true });
    expect(verdict.status).toBe("ready");
    expect(verdict.blocking).toEqual([]);
  });

  it("ignores rain on another corridor", () => {
    expect(verdictWith([rain("B", "21:00", "03:00")]).status).toBe("ready");
  });

  it("gives one reason per overlapping rain window", () => {
    const verdict = verdictWith([rain("A", "21:00", "22:00"), rain("A", "23:00", "23:30")]);
    expect(codes(verdict.blocking)).toEqual(["rain-not-cleared", "rain-not-cleared"]);
  });
});

describe("R4a rain nearby", () => {
  it("is at risk when rain ends 29 min before the start", () => {
    const verdict = lateVerdictWith([rain("A", "21:00", "03:01")]);
    expect(verdict.status).toBe("at-risk");
    expect(plain(verdict.risks)).toEqual(
      plain([
        {
          code: "rain-near",
          corridor: "A",
          rain: { start: at("21:00"), end: at("03:01") },
          gap: Temporal.Duration.from({ minutes: 29 }),
        },
      ]),
    );
  });

  it("is not at risk when rain ends 30 min before the start", () => {
    expect(lateVerdictWith([rain("A", "21:00", "03:00")]).status).toBe("ready");
  });

  it("is at risk when rain starts exactly at the end (touching)", () => {
    const verdict = lateVerdictWith([rain("A", "05:00", "06:00")]);
    expect(verdict.status).toBe("at-risk");
    expect(verdict.risks[0]?.code).toBe("rain-near");
  });

  it("is at risk when rain starts 29 min after the end, not at 30", () => {
    expect(lateVerdictWith([rain("A", "05:29", "06:00")]).status).toBe("at-risk");
    expect(lateVerdictWith([rain("A", "05:30", "06:00")]).status).toBe("ready");
  });

  it("does not apply to a rain-cleared truck", () => {
    const verdict = verdictWith([rain("A", "01:15", "02:00")], { rainCleared: true });
    expect(verdict.status).toBe("ready");
  });
});
