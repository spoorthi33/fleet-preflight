import { describe, expect, it } from "vitest";

import type { Night } from "./night";
import { at, mission, night, plain, rain, truck } from "./night.fixture";
import type { Suggestion } from "./suggestion";
import { suggestTrucks } from "./suggestion";

/** The suggestions worked example in docs/rules.md: M1 is blocked on T1. */
const workedExample = night({
  trucks: [
    truck("T1", { passValidUntil: at("00:40") }),
    truck("T2", { rainCleared: true }),
    truck("T3", { rainCleared: true, passValidUntil: at("07:00") }),
    truck("T4", { rainCleared: true, passValidUntil: at("02:00"), startTerminal: "Pinecrest" }),
    truck("T5"),
  ],
  missions: [
    mission("M1", "T1", "21:30", "01:15"),
    mission("M3", "T3", "20:00", "21:45", { from: "Stonebridge", to: "Larkfield" }),
  ],
  rain: [rain("A", "21:00", "03:00")],
});

function suggestionsFor(tonight: Night, missionId = "M1"): readonly Suggestion[] {
  const result = suggestTrucks(tonight, missionId);
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result.suggestions;
}

function suggestionFor(tonight: Night, truckId: string): Suggestion | undefined {
  return suggestionsFor(tonight).find((suggestion) => suggestion.truckId === truckId);
}

/** M1 blocked on T1, plus the given candidate trucks and missions. */
function withCandidates(parts: Partial<Night>): Night {
  return night({
    ...parts,
    trucks: [truck("T1", { passValidUntil: at("00:40") }), ...(parts.trucks ?? [])],
    missions: [mission("M1", "T1", "21:30", "01:15"), ...(parts.missions ?? [])],
  });
}

describe("suggestions", () => {
  it("worked example: ranks by delay, then pass margin, then id", () => {
    expect(suggestionsFor(workedExample).map((s) => s.truckId)).toEqual(["T2", "T4", "T3"]);
  });

  it("an idle truck at the mission's from gives zero delay", () => {
    const t2 = suggestionFor(workedExample, "T2");
    expect(plain(t2)).toEqual(
      plain({
        truckId: "T2",
        delay: Temporal.Duration.from({ minutes: 0 }),
        start: at("21:30"),
        end: at("01:15"),
        risks: [],
        qualifies: {
          location: "Larkfield",
          freeAt: at("18:00"),
          repositioned: false,
          rainCleared: true,
          passValidUntil: at("08:00"),
          passMargin: Temporal.Duration.from({ minutes: 405 }),
        },
      }),
    );
  });

  it("reposition adds 45 min", () => {
    const tonight = withCandidates({
      now: at("21:00"),
      trucks: [truck("T6", { rainCleared: true, startTerminal: "Pinecrest" })],
    });
    const t6 = suggestionFor(tonight, "T6");
    expect(t6?.qualifies.repositioned).toBe(true);
    expect(t6?.qualifies.location).toBe("Pinecrest");
    expect(t6?.delay.total("minutes")).toBe(15);
    expect(t6?.start.toString()).toBe(at("21:45").toString());
  });

  it("free time is the last mission's end + 30 min", () => {
    const tonight = withCandidates({
      trucks: [truck("T7", { rainCleared: true })],
      missions: [mission("M7", "T7", "19:00", "21:15", { from: "Stonebridge", to: "Larkfield" })],
    });
    const t7 = suggestionFor(tonight, "T7");
    expect(t7?.qualifies.freeAt.toString()).toBe(at("21:45").toString());
    expect(t7?.delay.total("minutes")).toBe(15);
  });

  it("a truck still on a mission at the start is suggested with a delay", () => {
    const t3 = suggestionFor(workedExample, "T3");
    expect(t3?.qualifies.location).toBe("Larkfield");
    expect(t3?.qualifies.freeAt.toString()).toBe(at("22:15").toString());
    expect(t3?.delay.total("minutes")).toBe(45);

    // Ends at another terminal: 21:45 + 30 turnaround + 45 reposition = 23:00.
    const tonight = withCandidates({
      trucks: [truck("T8", { rainCleared: true })],
      missions: [mission("M8", "T8", "20:00", "21:45", { from: "Larkfield", to: "Pinecrest" })],
    });
    const t8 = suggestionFor(tonight, "T8");
    expect(t8?.qualifies.location).toBe("Pinecrest");
    expect(t8?.qualifies.repositioned).toBe(true);
    expect(t8?.delay.total("minutes")).toBe(90);
    expect(t8?.start.toString()).toBe(at("23:00").toString());
  });

  it("free time is never earlier than now", () => {
    const tonight = withCandidates({
      now: at("23:00"),
      trucks: [truck("T9", { rainCleared: true })],
      missions: [mission("M9", "T9", "18:00", "19:00", { from: "Stonebridge", to: "Larkfield" })],
    });
    const t9 = suggestionFor(tonight, "T9");
    expect(t9?.qualifies.freeAt.toString()).toBe(at("23:00").toString());
    expect(t9?.start.toString()).toBe(at("23:00").toString());
  });

  it("never starts in the past: a mission whose start has passed gets a delay > 0", () => {
    const tonight = night({ ...workedExample, now: at("22:00") });
    const t2 = suggestionFor(tonight, "T2");
    expect(t2?.delay.total("minutes")).toBe(30);
    expect(t2?.start.toString()).toBe(at("22:00").toString());
    for (const suggestion of suggestionsFor(tonight)) {
      expect(Temporal.Instant.compare(suggestion.start, tonight.now)).toBeGreaterThanOrEqual(0);
      expect(suggestion.delay.sign).toBe(1);
    }
  });

  it("finds a truck's location from missions up to the moved start, not the planned start", () => {
    // M1 was due at 21:30; now is 23:00. T9 ran Larkfield -> Pinecrest 21:40-22:20, after the planned
    // start, so it is at Pinecrest: free at 23:00, plus 45 min reposition.
    const tonight = withCandidates({
      now: at("23:00"),
      trucks: [truck("T9", { rainCleared: true })],
      missions: [mission("X", "T9", "21:40", "22:20", { from: "Larkfield", to: "Pinecrest" })],
    });
    const t9 = suggestionFor(tonight, "T9");
    expect(t9?.qualifies.location).toBe("Pinecrest");
    expect(t9?.qualifies.repositioned).toBe(true);
    expect(t9?.qualifies.freeAt.toString()).toBe(at("23:00").toString());
    expect(t9?.start.toString()).toBe(at("23:45").toString());
    expect(t9?.delay.total("minutes")).toBe(135);
  });

  it("breaks a tie on start and end by mission id, whatever order the night lists them in", () => {
    // Found by the property test with numRuns 20000 (seed 2143503465): two missions on one truck
    // with the same window gave a location that depended on their order in the night.
    const ma = mission("MA", "T7", "19:00", "20:30", { from: "Larkfield", to: "Stonebridge" });
    const mb = mission("MB", "T7", "19:00", "20:30", { from: "Larkfield", to: "Willowmere" });
    for (const missions of [
      [ma, mb],
      [mb, ma],
    ]) {
      const tonight = withCandidates({ trucks: [truck("T7", { rainCleared: true })], missions });
      expect(suggestionFor(tonight, "T7")?.qualifies.location).toBe("Willowmere");
    }
  });

  it("the delay shifts the whole window", () => {
    const t3 = suggestionFor(workedExample, "T3");
    expect(t3?.start.toString()).toBe(at("22:15").toString());
    expect(t3?.end.toString()).toBe(at("02:00").toString());
  });

  it("skips a truck that breaks R1", () => {
    expect(suggestionFor(workedExample, "T5")).toBeUndefined();
  });

  it("skips a truck that breaks R2", () => {
    const tonight = withCandidates({
      trucks: [truck("T6", { rainCleared: true, passValidUntil: at("01:00") })],
    });
    expect(suggestionFor(tonight, "T6")).toBeUndefined();
  });

  it("skips a truck that breaks R3 with its next mission", () => {
    const tonight = withCandidates({
      trucks: [truck("T6", { rainCleared: true })],
      missions: [mission("M6", "T6", "01:30", "03:00", { from: "Stonebridge", to: "Larkfield" })],
    });
    expect(suggestionFor(tonight, "T6")).toBeUndefined();
  });

  it("R3 checks the next mission against the shifted window", () => {
    // Free at 22:15, so the window moves to 22:15 -> 02:00; the next mission at 02:15 is 15 min away.
    const tonight = withCandidates({
      trucks: [truck("T3", { rainCleared: true })],
      missions: [
        mission("M3", "T3", "20:00", "21:45", { from: "Stonebridge", to: "Larkfield" }),
        mission("M4", "T3", "02:15", "03:00", { from: "Larkfield", to: "Stonebridge" }),
      ],
    });
    expect(suggestionFor(tonight, "T3")).toBeUndefined();
  });

  it("skips a truck that could not reach its next mission at another terminal", () => {
    // M1 ends at Stonebridge at 01:15; M6 starts at Willowmere at 02:00. The 45 min gap passes R3, but
    // the truck needs 01:15 + 30 + 45 = 02:30.
    const tonight = withCandidates({
      trucks: [truck("T6", { rainCleared: true })],
      missions: [mission("M6", "T6", "02:00", "03:00", { from: "Willowmere", to: "Stonebridge" })],
    });
    expect(suggestionFor(tonight, "T6")).toBeUndefined();
  });

  it("picks the next mission on a tied start by end, then id, whatever order the night lists them in", () => {
    // M1 ends at Stonebridge at 01:15. MA leaves Stonebridge at 02:00 (45 min, enough turnaround);
    // MB leaves Willowmere at 02:00 (needs 75 min). MA comes first by id, so T7 can take M1.
    const ma = mission("MA", "T7", "02:00", "03:00", { from: "Stonebridge", to: "Larkfield" });
    const mb = mission("MB", "T7", "02:00", "03:00", { from: "Willowmere", to: "Larkfield" });
    for (const missions of [
      [ma, mb],
      [mb, ma],
    ]) {
      const tonight = withCandidates({ trucks: [truck("T7", { rainCleared: true })], missions });
      expect(suggestionFor(tonight, "T7")?.truckId).toBe("T7");
    }
  });

  it("allows a next mission at another terminal starting exactly at end + 30 + 45", () => {
    const tonight = withCandidates({
      trucks: [truck("T6", { rainCleared: true })],
      missions: [mission("M6", "T6", "02:30", "03:30", { from: "Willowmere", to: "Stonebridge" })],
    });
    expect(suggestionFor(tonight, "T6")?.delay.total("minutes")).toBe(0);
  });

  it("a next mission from the same terminal needs only the turnaround", () => {
    const tonight = withCandidates({
      trucks: [truck("T6", { rainCleared: true })],
      missions: [mission("M6", "T6", "01:45", "03:00", { from: "Stonebridge", to: "Willowmere" })],
    });
    expect(suggestionFor(tonight, "T6")?.delay.total("minutes")).toBe(0);
  });

  it("keeps an at-risk truck, with its risks", () => {
    const t4 = suggestionFor(workedExample, "T4");
    expect(plain(t4?.risks)).toEqual(
      plain([
        {
          code: "pass-expires-soon",
          passValidUntil: at("02:00"),
          margin: Temporal.Duration.from({ minutes: 45 }),
        },
      ]),
    );
  });

  it("breaks ties by truck id", () => {
    const tonight = withCandidates({
      trucks: [truck("Tb", { rainCleared: true }), truck("Ta", { rainCleared: true })],
    });
    expect(suggestionsFor(tonight).map((s) => s.truckId)).toEqual(["Ta", "Tb"]);
  });

  it("returns at most 3", () => {
    const tonight = withCandidates({
      trucks: ["Ta", "Tb", "Tc", "Td", "Te"].map((id) => truck(id, { rainCleared: true })),
    });
    expect(suggestionsFor(tonight).map((s) => s.truckId)).toEqual(["Ta", "Tb", "Tc"]);
  });

  it("never suggests the current truck", () => {
    const tonight = night({
      trucks: [truck("T1"), truck("T2")],
      missions: [mission("M1", "T1", "21:30", "01:15")],
    });
    expect(suggestionsFor(tonight).map((s) => s.truckId)).toEqual(["T2"]);
  });

  it("an unknown mission is a value, not an exception", () => {
    expect(suggestTrucks(workedExample, "M404")).toEqual({ ok: false, reason: "mission-unknown" });
  });
});
