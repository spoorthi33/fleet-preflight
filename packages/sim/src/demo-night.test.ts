import type { Night, Status, Suggestion } from "@fleet-preflight/domain";
import { assign, evaluateMission, evaluateNight, suggestTrucks } from "@fleet-preflight/domain";
import { describe, expect, it } from "vitest";

import { at, demoNight, demoNightSpan } from "./demo-night";

const rainOn = demoNight({ rainOnCorridorA: true });
const rainOff = demoNight({ rainOnCorridorA: false });

function statuses(night: Night): Record<string, Status> {
  return Object.fromEntries(
    evaluateNight(night).map((verdict) => [verdict.missionId, verdict.status]),
  );
}

/** Blocking and risk reason codes per mission, only for missions that have any. */
function reasonCodes(night: Night): Record<string, readonly string[]> {
  return Object.fromEntries(
    evaluateNight(night)
      .map(
        (verdict) =>
          [
            verdict.missionId,
            [...verdict.blocking, ...verdict.risks].map((reason) => reason.code),
          ] as const,
      )
      .filter(([, codes]) => codes.length > 0),
  );
}

function suggestionsFor(night: Night, missionId: string): readonly Suggestion[] {
  const result = suggestTrucks(night, missionId);
  if (!result.ok) {
    throw new Error(`unknown mission ${missionId}`);
  }
  return result.suggestions;
}

function blockedIds(night: Night): string[] {
  return evaluateNight(night)
    .filter((verdict) => verdict.status === "blocked")
    .map((verdict) => verdict.missionId);
}

function missionIn(night: Night, missionId: string) {
  const mission = night.missions.find((each) => each.id === missionId);
  if (mission === undefined) {
    throw new Error(`unknown mission ${missionId}`);
  }
  return mission;
}

const READY_BOTH_NIGHTS = {
  "M-101": "ready",
  "M-104": "ready",
  "M-115": "ready",
  "M-118": "ready",
  "M-119": "ready",
  "M-121": "ready",
  "M-123": "ready",
  "M-125": "ready",
} as const;

describe("demo night with rain on corridor A", () => {
  it("blocks four missions, puts two at risk and shows the reassignment", () => {
    expect(statuses(rainOn)).toEqual({
      ...READY_BOTH_NIGHTS,
      "M-106": "blocked",
      "M-109": "at-risk",
      "M-112": "blocked",
      "M-114": "reassigned",
      "M-116": "blocked",
      "M-120": "at-risk",
      "M-127": "blocked",
    });
  });

  it("gives each mission its reasons, and the ready ones none", () => {
    expect(reasonCodes(rainOn)).toEqual({
      "M-106": ["rain-not-cleared"],
      "M-109": ["rain-near"],
      "M-112": ["rain-not-cleared", "pass-expires-before-end"],
      "M-116": ["rain-not-cleared"],
      "M-120": ["pass-expires-soon"],
      "M-127": ["rain-not-cleared"],
    });
  });

  it("offers idle T-014 for M-112 on time, and a late truck still out on another job", () => {
    const m112 = missionIn(rainOn, "M-112");
    const [first, ...rest] = suggestionsFor(rainOn, "M-112");
    expect(first?.truckId).toBe("T-014");
    expect(first?.delay.sign).toBe(0);
    expect(first?.qualifies.location).toBe("Cleveland");
    expect(first?.qualifies.repositioned).toBe(false);

    const late = rest.find((suggestion) =>
      rainOn.missions.some(
        (other) =>
          other.truckId === suggestion.truckId &&
          Temporal.Instant.compare(other.start, m112.start) <= 0 &&
          Temporal.Instant.compare(m112.start, other.end) < 0,
      ),
    );
    expect(late?.truckId).toBe("T-010");
    expect(late?.delay.total("minutes")).toBe(60);
  });

  it("ranks T-014 first for both M-106 and M-112", () => {
    expect(suggestionsFor(rainOn, "M-106")[0]?.truckId).toBe("T-014");
    expect(suggestionsFor(rainOn, "M-112")[0]?.truckId).toBe("T-014");
  });

  it("offers T-014 for M-106 only 4 h 45 late once M-112 is assigned to it", () => {
    const assigned = assign(rainOn, "M-112", "T-014");
    if (!assigned.ok) {
      throw new Error(`assign refused: ${assigned.reason}`);
    }
    const after = assigned.night;
    const m112 = evaluateMission(after, "M-112");
    expect(m112.ok && m112.verdict.status).toBe("reassigned");

    const onTime = suggestionsFor(after, "M-106").filter(
      (suggestion) => suggestion.truckId === "T-014" && suggestion.delay.sign === 0,
    );
    expect(onTime).toEqual([]);

    const t014 = suggestionsFor(after, "M-106").find(
      (suggestion) => suggestion.truckId === "T-014",
    );
    expect(t014?.delay.total("minutes")).toBe(4 * 60 + 45);
  });
});

describe("demo night without rain", () => {
  it("blocks only M-112, puts M-120 at risk and shows the reassignment", () => {
    expect(statuses(rainOff)).toEqual({
      ...READY_BOTH_NIGHTS,
      "M-106": "ready",
      "M-109": "ready",
      "M-112": "blocked",
      "M-114": "reassigned",
      "M-116": "ready",
      "M-120": "at-risk",
      "M-127": "ready",
    });
  });

  it("blocks M-112 by its pass only", () => {
    expect(reasonCodes(rainOff)).toEqual({
      "M-112": ["pass-expires-before-end"],
      "M-120": ["pass-expires-soon"],
    });
  });
});

describe.each([
  ["rain on", rainOn],
  ["rain off", rainOff],
])("demo night, %s", (_, night) => {
  it("has at least one suggestion for every blocked mission", () => {
    const without = blockedIds(night).filter((id) => suggestionsFor(night, id).length === 0);
    expect(blockedIds(night)).not.toEqual([]);
    expect(without).toEqual([]);
  });

  it("starts every blocked mission after now, so on-time swaps are possible", () => {
    const notAfterNow = blockedIds(night).filter(
      (id) => Temporal.Instant.compare(missionIn(night, id).start, night.now) <= 0,
    );
    expect(notAfterNow).toEqual([]);
  });

  it("records that M-114 moved from T-008 to T-009 at the same times", () => {
    const m114 = missionIn(night, "M-114");
    expect(m114.truckId).toBe("T-009");
    expect(night.reassignments).toEqual([
      {
        missionId: "M-114",
        originalTruckId: "T-008",
        originalStart: m114.start,
        originalEnd: m114.end,
      },
    ]);
  });

  it("uses only trucks and lanes that exist, with unique ids", () => {
    const truckIds = night.trucks.map((truck) => truck.id);
    const missionIds = night.missions.map((mission) => mission.id);
    expect(new Set(truckIds).size).toBe(10);
    expect(new Set(missionIds).size).toBe(15);
    const unknownTruck = night.missions.filter((mission) => !truckIds.includes(mission.truckId));
    const unknownLane = night.missions.filter(
      (mission) =>
        !night.lanes.some(
          (lane) =>
            (lane.from === mission.from && lane.to === mission.to) ||
            (lane.from === mission.to && lane.to === mission.from),
        ),
    );
    expect(unknownTruck.map((mission) => mission.id)).toEqual([]);
    expect(unknownLane.map((mission) => mission.id)).toEqual([]);
  });
});

describe("demoNight", () => {
  it("runs 18:00 to 06:00 on Thu 2026-12-17 with now at 20:40 UTC", () => {
    expect(rainOn.now).toEqual(Temporal.Instant.from("2026-12-17T20:40:00Z"));
    const nightStarts = Temporal.Instant.from("2026-12-17T18:00:00Z");
    const nightEnds = Temporal.Instant.from("2026-12-18T06:00:00Z");
    const outside = rainOn.missions.filter(
      (mission) =>
        Temporal.Instant.compare(mission.start, nightStarts) < 0 ||
        Temporal.Instant.compare(mission.end, nightEnds) > 0,
    );
    expect(outside.map((mission) => mission.id)).toEqual([]);
  });

  it("spans 18:00 Thu to 06:00 Fri UTC, and every mission fits inside it", () => {
    expect(demoNightSpan).toEqual({
      start: Temporal.Instant.from("2026-12-17T18:00:00Z"),
      end: Temporal.Instant.from("2026-12-18T06:00:00Z"),
    });
    const outside = rainOn.missions.filter(
      (mission) =>
        Temporal.Instant.compare(mission.start, demoNightSpan.start) < 0 ||
        Temporal.Instant.compare(mission.end, demoNightSpan.end) > 0,
    );
    expect(outside.map((mission) => mission.id)).toEqual([]);
  });

  it("places night times on the right day and refuses times outside the night", () => {
    expect(at("18:00")).toEqual(Temporal.Instant.from("2026-12-17T18:00:00Z"));
    expect(at("23:59")).toEqual(Temporal.Instant.from("2026-12-17T23:59:00Z"));
    expect(at("00:00")).toEqual(Temporal.Instant.from("2026-12-18T00:00:00Z"));
    expect(at("06:00")).toEqual(Temporal.Instant.from("2026-12-18T06:00:00Z"));
    expect(() => at("06:01")).toThrow(RangeError);
    expect(() => at("14:00")).toThrow(RangeError);
    expect(() => at("17:59")).toThrow(RangeError);
  });

  it("adds rain on corridor A from 21:00 to 03:00 only when asked", () => {
    expect(rainOn.rain).toEqual([
      {
        corridor: "A",
        start: Temporal.Instant.from("2026-12-17T21:00:00Z"),
        end: Temporal.Instant.from("2026-12-18T03:00:00Z"),
      },
    ]);
    expect(rainOff.rain).toEqual([]);
  });

  it("returns equal nights on every call, without sharing arrays", () => {
    const again = demoNight({ rainOnCorridorA: true });
    expect(again).toEqual(rainOn);
    expect(again.missions).not.toBe(rainOn.missions);
    expect(again.trucks).not.toBe(rainOn.trucks);
  });

  it("never changes its input", () => {
    const input = Object.freeze({ rainOnCorridorA: true });
    expect(demoNight(input)).toEqual(rainOn);
    expect(input).toEqual({ rainOnCorridorA: true });
  });
});
