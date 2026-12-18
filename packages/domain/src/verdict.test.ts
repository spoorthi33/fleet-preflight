import { describe, expect, it } from "vitest";

import {
  at,
  codes,
  mission,
  night,
  original,
  plain,
  rain,
  truck,
  verdictOf,
} from "./night.fixture";
import { evaluateMission, evaluateNight } from "./verdict";

/** The worked example in docs/rules.md. */
const workedExample = night({
  trucks: [truck("T1", { rainCleared: false, passValidUntil: at("00:40") })],
  missions: [mission("M1", "T1", "21:30", "01:15")],
  rain: [rain("A", "21:00", "03:00")],
});

describe("verdict", () => {
  it("worked example: blocked with two reasons, rain and pass", () => {
    const verdict = verdictOf(workedExample, "M1");
    expect(verdict.status).toBe("blocked");
    expect(plain(verdict.blocking)).toEqual(
      plain([
        { code: "rain-not-cleared", corridor: "A", rain: { start: at("21:00"), end: at("03:00") } },
        { code: "pass-expires-before-end", passValidUntil: at("00:40"), missionEnd: at("01:15") },
      ]),
    );
    expect(verdict.risks).toEqual([]);
  });

  it("reports every reason, not the first", () => {
    const tonight = night({
      ...workedExample,
      missions: [...workedExample.missions, mission("M2", "T1", "01:30", "03:00")],
    });
    expect(codes(verdictOf(tonight, "M1").blocking)).toEqual([
      "rain-not-cleared",
      "pass-expires-before-end",
      "turnaround-too-short",
    ]);
  });

  it("does not check risks when blocked", () => {
    const tonight = night({
      trucks: [truck("T1", { passValidUntil: at("01:45") })],
      missions: [mission("M1", "T1", "21:30", "01:15"), mission("M2", "T1", "01:30", "03:00")],
      rain: [rain("A", "01:15", "01:30")],
    });
    const verdict = verdictOf(tonight, "M1");
    expect(codes(verdict.blocking)).toEqual(["turnaround-too-short"]);
    expect(verdict.risks).toEqual([]);
  });

  it("is reassigned when moved to another truck and nothing applies", () => {
    const tonight = night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "21:30", "01:15")],
      reassignments: [original("M1", "T9", "21:30", "01:15")],
    });
    expect(verdictOf(tonight, "M1").status).toBe("reassigned");
  });

  it("is reassigned when only the window moved", () => {
    const tonight = night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "22:15", "02:00")],
      reassignments: [original("M1", "T1", "21:30", "01:15")],
    });
    expect(verdictOf(tonight, "M1").status).toBe("reassigned");
  });

  it("is not reassigned when on its original truck and window", () => {
    const tonight = night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "21:30", "01:15")],
      reassignments: [original("M1", "T1", "21:30", "01:15")],
    });
    expect(verdictOf(tonight, "M1").status).toBe("ready");
  });

  it("blocked and at-risk both beat reassigned", () => {
    const moved = [original("M1", "T9", "21:30", "01:15")];
    const blocked = night({ ...workedExample, reassignments: moved });
    expect(verdictOf(blocked, "M1").status).toBe("blocked");
    const atRisk = night({
      trucks: [truck("T1", { passValidUntil: at("01:45") })],
      missions: [mission("M1", "T1", "21:30", "01:15")],
      reassignments: moved,
    });
    expect(verdictOf(atRisk, "M1").status).toBe("at-risk");
  });

  it("is ready when nothing applies", () => {
    const tonight = night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "21:30", "01:15")],
    });
    expect(verdictOf(tonight, "M1")).toEqual({
      missionId: "M1",
      status: "ready",
      blocking: [],
      risks: [],
    });
  });

  it("blocks a mission whose lane has no corridor", () => {
    const tonight = night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "21:30", "01:15", { from: "Youngstown", to: "Pittsburgh" })],
    });
    expect(verdictOf(tonight, "M1").blocking).toEqual([
      { code: "lane-unknown", from: "Youngstown", to: "Pittsburgh" },
    ]);
  });

  it("blocks a mission whose truck is unknown", () => {
    const tonight = night({ missions: [mission("M1", "T404", "21:30", "01:15")] });
    expect(verdictOf(tonight, "M1").blocking).toEqual([{ code: "truck-unknown", truckId: "T404" }]);
  });

  it("an unknown mission is a value, not an exception", () => {
    expect(evaluateMission(workedExample, "M404")).toEqual({
      ok: false,
      reason: "mission-unknown",
    });
  });

  it("evaluates every mission of the night, in order", () => {
    const tonight = night({
      trucks: [truck("T1"), truck("T2")],
      missions: [mission("M2", "T2", "22:00", "23:00"), mission("M1", "T1", "21:30", "01:15")],
    });
    expect(evaluateNight(tonight).map((verdict) => verdict.missionId)).toEqual(["M2", "M1"]);
  });
});
