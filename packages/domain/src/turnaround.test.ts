import { describe, expect, it } from "vitest";

import type { Mission } from "./night";
import { codes, mission, night, plain, truck, verdictOf } from "./night.fixture";

function tonightWith(missions: Mission[]) {
  return night({ trucks: [truck("T3"), truck("T4")], missions });
}

describe("R3 one job at a time", () => {
  it("blocks both missions with a 29 min gap", () => {
    const tonight = tonightWith([
      mission("M3", "T3", "22:00", "23:30"),
      mission("M4", "T3", "23:59", "01:00"),
    ]);
    expect(verdictOf(tonight, "M3").status).toBe("blocked");
    expect(verdictOf(tonight, "M4").status).toBe("blocked");
  });

  it("lists its reasons in time order, whatever order the night lists the missions in", () => {
    const m3 = mission("M3", "T3", "22:00", "23:30");
    const m5 = mission("M5", "T3", "23:40", "00:30");
    const m4 = mission("M4", "T3", "21:00", "22:10");
    for (const missions of [
      [m3, m5, m4],
      [m5, m4, m3],
    ]) {
      const others = verdictOf(tonightWith(missions), "M3").blocking.map((reason) =>
        reason.code === "turnaround-too-short" ? reason.otherMissionId : reason.code,
      );
      expect(others).toEqual(["M4", "M5"]);
    }
  });

  it("reason names the other mission and the gap", () => {
    const tonight = tonightWith([
      mission("M3", "T3", "22:00", "23:30"),
      mission("M4", "T3", "23:59", "01:00"),
    ]);
    const gap = Temporal.Duration.from({ minutes: 29 });
    expect(plain(verdictOf(tonight, "M3").blocking)).toEqual(
      plain([{ code: "turnaround-too-short", otherMissionId: "M4", gap }]),
    );
    expect(plain(verdictOf(tonight, "M4").blocking)).toEqual(
      plain([{ code: "turnaround-too-short", otherMissionId: "M3", gap }]),
    );
  });

  it("allows a gap of exactly 30 min", () => {
    const tonight = tonightWith([
      mission("M3", "T3", "22:00", "23:30"),
      mission("M4", "T3", "00:00", "01:00"),
    ]);
    expect(verdictOf(tonight, "M3").status).toBe("ready");
    expect(verdictOf(tonight, "M4").status).toBe("ready");
  });

  it("blocks both overlapping missions, with a negative gap", () => {
    const tonight = tonightWith([
      mission("M3", "T3", "22:00", "23:30"),
      mission("M4", "T3", "23:00", "01:00"),
    ]);
    expect(plain(verdictOf(tonight, "M4").blocking)).toEqual(
      plain([
        {
          code: "turnaround-too-short",
          otherMissionId: "M3",
          gap: Temporal.Duration.from({ minutes: -30 }),
        },
      ]),
    );
    expect(codes(verdictOf(tonight, "M3").blocking)).toEqual(["turnaround-too-short"]);
  });

  it("ignores missions on other trucks", () => {
    const tonight = tonightWith([
      mission("M3", "T3", "22:00", "23:30"),
      mission("M4", "T4", "22:30", "01:00"),
    ]);
    expect(verdictOf(tonight, "M3").status).toBe("ready");
    expect(verdictOf(tonight, "M4").status).toBe("ready");
  });

  it("planned missions are checked on time only, not on where the truck is", () => {
    // M4 starts at Willowmere 45 min after M3 ends at Stonebridge: no reposition time, but R3 passes.
    const tonight = tonightWith([
      mission("M3", "T3", "22:00", "23:30"),
      mission("M4", "T3", "00:15", "01:00", { from: "Willowmere", to: "Stonebridge" }),
    ]);
    expect(verdictOf(tonight, "M3").status).toBe("ready");
    expect(verdictOf(tonight, "M4").status).toBe("ready");
  });
});
