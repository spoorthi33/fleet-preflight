import type { BlockingReason, Night, RiskReason, Suggestion } from "@fleet-preflight/domain";
import { PASS_MARGIN, RAIN_MARGIN, REPOSITION, TURNAROUND } from "@fleet-preflight/domain";
import { demoNight } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import {
  describeDelay,
  describeQualification,
  describeReason,
  describeReassignment,
  describeRefusal,
  describeStarted,
  introSentence,
  introShort,
  ruleSentences,
  statusLabel,
  summarySentence,
} from "./describe";
import { formatDuration } from "./format";

const instant = (iso: string) => Temporal.Instant.from(iso);
const minutes = (value: number) => Temporal.Duration.from({ minutes: value });
const rain = { start: instant("2026-12-17T21:00:00Z"), end: instant("2026-12-18T03:00:00Z") };
const onT005 = { truckId: "T-005" };

describe("describeReason", () => {
  const cases: readonly [string, BlockingReason | RiskReason, string][] = [
    [
      "rain-not-cleared",
      { code: "rain-not-cleared", corridor: "A", rain },
      "T-005 isn't cleared for rain. Corridor A has rain 21:00–03:00.",
    ],
    [
      "pass-expires-before-end",
      {
        code: "pass-expires-before-end",
        passValidUntil: instant("2026-12-18T00:30:00Z"),
        missionEnd: instant("2026-12-18T01:30:00Z"),
      },
      "T-005's pass runs out at 00:30, before the mission ends at 01:30.",
    ],
    [
      "turnaround-too-short, overlapping",
      { code: "turnaround-too-short", otherMissionId: "M-121", gap: minutes(-15) },
      "Overlaps M-121 on the same truck.",
    ],
    [
      "turnaround-too-short, touching",
      { code: "turnaround-too-short", otherMissionId: "M-121", gap: minutes(0) },
      "Back to back with M-121 on the same truck. It needs 30 min between missions.",
    ],
    [
      "turnaround-too-short, short gap",
      { code: "turnaround-too-short", otherMissionId: "M-121", gap: minutes(20) },
      "Only 20 min between this and M-121 on the same truck. It needs 30 min between missions.",
    ],
    [
      "next-mission-unreachable",
      {
        code: "next-mission-unreachable",
        nextMissionId: "M-123",
        from: "Erie",
        to: "Canton",
        gap: minutes(45),
      },
      "T-005 can't reach M-123 in time: it ends at Erie 45 min before M-123 leaves Canton, and needs 1 h 15 min.",
    ],
    [
      "next-mission-unreachable, touching",
      {
        code: "next-mission-unreachable",
        nextMissionId: "M-123",
        from: "Erie",
        to: "Canton",
        gap: minutes(0),
      },
      "T-005 can't reach M-123 in time: it ends at Erie just as M-123 leaves Canton, and needs 1 h 15 min.",
    ],
    [
      "next-mission-unreachable, overlapping",
      {
        code: "next-mission-unreachable",
        nextMissionId: "M-123",
        from: "Erie",
        to: "Canton",
        gap: minutes(-10),
      },
      "T-005 can't reach M-123 in time: it would still be on this mission when M-123 leaves Canton.",
    ],
    [
      "lane-unknown",
      { code: "lane-unknown", from: "Cleveland", to: "Youngstown" },
      "No corridor is known for Cleveland–Youngstown, so the weather can't be checked.",
    ],
    [
      "truck-unknown",
      { code: "truck-unknown", truckId: "T-099" },
      "Truck T-099 isn't in tonight's data.",
    ],
    [
      "rain-near",
      { code: "rain-near", corridor: "A", rain, gap: minutes(15) },
      "T-005 isn't cleared for rain. Corridor A has rain 21:00–03:00, 15 min from this mission.",
    ],
    [
      "rain-near, touching",
      { code: "rain-near", corridor: "A", rain, gap: minutes(0) },
      "T-005 isn't cleared for rain. Corridor A has rain 21:00–03:00, right next to this mission.",
    ],
    [
      "pass-expires-soon",
      {
        code: "pass-expires-soon",
        passValidUntil: instant("2026-12-18T02:40:00Z"),
        margin: minutes(40),
      },
      "T-005's pass runs out at 02:40, only 40 min after the mission ends.",
    ],
  ];

  it.each(cases)("words %s", (_, reason, sentence) => {
    expect(describeReason(reason, onT005)).toBe(sentence);
  });

  it("covers every reason code", () => {
    const codes = new Set(cases.map(([, reason]) => reason.code));
    expect([...codes].toSorted()).toEqual([
      "lane-unknown",
      "next-mission-unreachable",
      "pass-expires-before-end",
      "pass-expires-soon",
      "rain-near",
      "rain-not-cleared",
      "truck-unknown",
      "turnaround-too-short",
    ]);
  });
});

describe("describeRefusal", () => {
  const assignment = { missionId: "M-101", truckId: "T-004" };

  it.each([
    ["mission-unknown", "Mission M-101 isn't in tonight's data."],
    ["truck-unknown", "Truck T-004 isn't in tonight's data."],
    ["same-truck", "M-101 is already on T-004."],
  ] as const)("words %s", (reason, sentence) => {
    expect(describeRefusal({ assignment, position: 0, refusal: { ok: false, reason } })).toBe(
      sentence,
    );
  });

  it("words not-qualified with every reason, about the truck asked for", () => {
    expect(
      describeRefusal({
        assignment,
        position: 0,
        refusal: {
          ok: false,
          reason: "not-qualified",
          blocking: [
            { code: "rain-not-cleared", corridor: "A", rain },
            { code: "turnaround-too-short", otherMissionId: "M-118", gap: minutes(-30) },
          ],
        },
      }),
    ).toBe(
      "T-004 can't take M-101 now. T-004 isn't cleared for rain. Corridor A has rain 21:00–03:00. Overlaps M-118 on the same truck.",
    );
  });
});

describe("describeStarted", () => {
  const start = instant("2026-12-17T19:00:00Z");
  const end = instant("2026-12-17T22:00:00Z");
  const started = (now: string) =>
    ({ code: "mission-started", start, end, now: instant(now) }) as const;

  it("says since when a running mission has been underway", () => {
    expect(describeStarted(started("2026-12-17T20:40:00Z"))).toBe(
      "Underway since 19:00, so it can't be moved.",
    );
  });

  it("counts a mission starting exactly now as underway", () => {
    expect(describeStarted(started("2026-12-17T19:00:00Z"))).toBe(
      "Underway since 19:00, so it can't be moved.",
    );
  });

  it("says when a mission finished, including one that ended exactly now", () => {
    expect(describeStarted(started("2026-12-17T22:00:00Z"))).toBe(
      "Finished at 22:00, so it can't be moved.",
    );
    expect(describeStarted(started("2026-12-17T23:00:00Z"))).toBe(
      "Finished at 22:00, so it can't be moved.",
    );
  });

  it("adds 'as planned' when nothing else is said about the mission", () => {
    expect(describeStarted(started("2026-12-17T20:40:00Z"), { asPlanned: true })).toBe(
      "Underway since 19:00 as planned, so it can't be moved.",
    );
    expect(describeStarted(started("2026-12-17T23:00:00Z"), { asPlanned: true })).toBe(
      "Finished at 22:00 as planned, so it can't be moved.",
    );
  });

  it("words the refusal of an assign for it", () => {
    expect(
      describeRefusal({
        assignment: { missionId: "M-115", truckId: "T-008" },
        position: 0,
        refusal: { ok: false, reason: "mission-started", started: started("2026-12-17T20:40:00Z") },
      }),
    ).toBe("M-115 can't be moved: underway since 19:00.");
  });
});

describe("describeDelay", () => {
  it("says on time for no delay, otherwise how late", () => {
    expect(describeDelay(minutes(0))).toBe("on time");
    expect(describeDelay(minutes(60))).toBe("1 h late");
    expect(describeDelay(minutes(4 * 60 + 45))).toBe("4 h 45 min late");
  });
});

describe("describeQualification", () => {
  const suggestion: Suggestion = {
    truckId: "T-014",
    delay: minutes(0),
    start: instant("2026-12-17T21:30:00Z"),
    end: instant("2026-12-18T01:30:00Z"),
    risks: [],
    qualifies: {
      location: "Cleveland",
      freeAt: instant("2026-12-17T20:40:00Z"),
      repositioned: false,
      rainCleared: true,
      passValidUntil: instant("2026-12-18T18:00:00Z"),
      passMargin: minutes(16 * 60 + 30),
    },
  };

  it("says where the truck is, when it's free, rain and pass", () => {
    expect(describeQualification(suggestion)).toBe(
      "At Cleveland, free 20:40. Rain-cleared. Pass until 18:00, 16 h 30 min after it ends.",
    );
  });

  it("mentions the reposition and a truck not cleared for rain", () => {
    expect(
      describeQualification({
        ...suggestion,
        qualifies: {
          ...suggestion.qualifies,
          location: "Youngstown",
          freeAt: instant("2026-12-17T21:00:00Z"),
          repositioned: true,
          rainCleared: false,
        },
      }),
    ).toBe(
      "At Youngstown, free 21:00, plus 45 min to reposition. Not rain-cleared. Pass until 18:00, 16 h 30 min after it ends.",
    );
  });
});

describe("describeReassignment", () => {
  const record = {
    missionId: "M-112",
    originalTruckId: "T-005",
    originalStart: instant("2026-12-17T21:30:00Z"),
    originalEnd: instant("2026-12-18T01:30:00Z"),
  };
  const planned = {
    id: "M-112",
    truckId: "T-014",
    from: "Cleveland",
    to: "Erie",
    start: record.originalStart,
    end: record.originalEnd,
  } as const;

  it("names the original truck", () => {
    expect(describeReassignment(record, planned)).toBe("Reassigned from T-005");
  });

  it("adds the planned times when they moved", () => {
    expect(
      describeReassignment(record, {
        ...planned,
        start: instant("2026-12-17T22:30:00Z"),
        end: instant("2026-12-18T02:30:00Z"),
      }),
    ).toBe("Reassigned from T-005 (planned 21:30–01:30)");
  });

  it("says only the times moved when it is back on its own truck", () => {
    expect(
      describeReassignment(record, {
        ...planned,
        truckId: "T-005",
        start: instant("2026-12-17T22:30:00Z"),
        end: instant("2026-12-18T02:30:00Z"),
      }),
    ).toBe("Moved from 21:30–01:30");
  });
});

describe("statusLabel and summarySentence", () => {
  it("labels each status", () => {
    expect(
      (["ready", "at-risk", "blocked", "reassigned"] as const).map((status) => statusLabel(status)),
    ).toEqual(["Ready", "At risk", "Blocked", "Reassigned"]);
  });

  it("sums up the counts most urgent first, leaving out zeros", () => {
    expect(summarySentence({ blocked: 4, "at-risk": 2, reassigned: 1, ready: 8 }, 0)).toBe(
      "4 blocked, 2 at risk, 1 reassigned, 8 ready.",
    );
    expect(summarySentence({ blocked: 1, "at-risk": 1, reassigned: 0, ready: 13 }, 0)).toBe(
      "1 blocked, 1 at risk, 13 ready.",
    );
  });

  it("says how many assignments couldn't be applied", () => {
    const counts = { blocked: 4, "at-risk": 2, reassigned: 1, ready: 8 };
    expect(summarySentence(counts, 1)).toBe(
      "4 blocked, 2 at risk, 1 reassigned, 8 ready. 1 assignment couldn't be applied.",
    );
    expect(summarySentence(counts, 2)).toMatch(/2 assignments couldn't be applied\.$/);
  });

  it("says when there are no missions", () => {
    expect(summarySentence({ blocked: 0, "at-risk": 0, reassigned: 0, ready: 0 }, 0)).toBe(
      "No missions tonight.",
    );
  });
});

describe("introSentence", () => {
  it("counts the demo night and names its rain", () => {
    expect(introSentence(demoNight({ rainOnCorridorA: true }))).toBe(
      "A fictional overnight fleet: 10 driverless trucks, 5 terminals, 15 missions. " +
        "Rain is forecast on Corridor A 21:00–03:00.",
    );
  });

  it("says no rain is forecast when there is none", () => {
    expect(introSentence(demoNight({ rainOnCorridorA: false }))).toBe(
      "A fictional overnight fleet: 10 driverless trucks, 5 terminals, 15 missions. " +
        "No rain is forecast tonight.",
    );
  });

  it("follows the night, not fixed numbers", () => {
    const night = demoNight({ rainOnCorridorA: true });
    const changed: Night = {
      ...night,
      // T-014 has no missions; M-127 is on T-004.
      trucks: night.trucks.filter((truck) => truck.id !== "T-014"),
      missions: night.missions.filter((mission) => mission.id !== "M-127"),
      rain: [
        ...night.rain,
        {
          corridor: "C",
          start: instant("2026-12-18T01:00:00Z"),
          end: instant("2026-12-18T02:30:00Z"),
        },
      ],
    };
    expect(introSentence(changed)).toBe(
      "A fictional overnight fleet: 9 driverless trucks, 5 terminals, 14 missions. " +
        "Rain is forecast on Corridor A 21:00–03:00 and Corridor C 01:00–02:30.",
    );
  });

  it("counts a terminal only once, wherever it is named", () => {
    const night = demoNight({ rainOnCorridorA: false });
    const oneLane: Night = {
      ...night,
      lanes: [{ from: "Cleveland", to: "Erie", corridor: "A" }],
      trucks: night.trucks.slice(0, 1),
      missions: [],
    };
    // T-001 starts at Cleveland, already named by the lane.
    expect(introSentence(oneLane)).toContain("1 driverless truck, 2 terminals, 0 missions.");
  });
});

describe("introShort", () => {
  it("says the same as the full sentence in one short line", () => {
    expect(introShort(demoNight({ rainOnCorridorA: true }))).toBe(
      "Fictional fleet: 10 trucks · 5 terminals · 15 missions · Rain on A 21:00–03:00",
    );
    expect(introShort(demoNight({ rainOnCorridorA: false }))).toBe(
      "Fictional fleet: 10 trucks · 5 terminals · 15 missions · No rain",
    );
  });

  it("follows the night, like the full sentence", () => {
    const night = demoNight({ rainOnCorridorA: true });
    const changed: Night = {
      ...night,
      trucks: night.trucks.slice(0, 1),
      missions: night.missions.slice(0, 1),
      rain: [
        ...night.rain,
        {
          corridor: "C",
          start: instant("2026-12-18T01:00:00Z"),
          end: instant("2026-12-18T02:30:00Z"),
        },
      ],
    };
    expect(introShort(changed)).toBe(
      "Fictional fleet: 1 truck · 5 terminals · 1 mission · Rain on A 21:00–03:00, C 01:00–02:30",
    );
    expect(introSentence(changed)).toContain("1 driverless truck, 5 terminals, 1 mission.");
  });
});

const text = (groups: ReturnType<typeof ruleSentences>) =>
  groups.flatMap((group) => [group.heading, group.intro, ...group.rules]).join("\n");

describe("ruleSentences", () => {
  it("states the domain's margins, so the page can't disagree with the code", () => {
    const rules = text(ruleSentences());
    for (const margin of [TURNAROUND, RAIN_MARGIN, PASS_MARGIN, REPOSITION]) {
      expect(rules).toContain(formatDuration(margin));
    }
    expect(rules).toContain(formatDuration(TURNAROUND.add(REPOSITION)));
  });

  it("writes whatever margins it is given, not fixed numbers", () => {
    const madeUp = {
      TURNAROUND: minutes(17),
      RAIN_MARGIN: minutes(23),
      PASS_MARGIN: minutes(41),
      REPOSITION: minutes(53),
    };
    const rules = text(ruleSentences(madeUp));
    for (const value of ["17 min", "23 min", "41 min", "53 min", "1 h 10 min"]) {
      expect(rules).toContain(value);
    }
    for (const value of ["30 min", "45 min", "1 h 15 min"]) {
      expect(rules).not.toContain(value);
    }
  });

  it("groups the rules by the status they lead to", () => {
    expect(ruleSentences().map((group) => group.heading)).toEqual([
      "Blocked",
      "At risk",
      "Reassigned or ready",
      "Finding another truck",
    ]);
  });
});
