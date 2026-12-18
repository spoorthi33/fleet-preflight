import { describe, expect, it } from "vitest";

import { assign } from "./assign";
import type { Night } from "./night";
import {
  at,
  deepFreeze,
  mission,
  night,
  original,
  plain,
  rain,
  truck,
  verdictOf,
} from "./night.fixture";
import { suggestTrucks } from "./suggestion";

/** M1 blocked on T1; T3 is busy until 21:45 at Cleveland; T5 is not rain-cleared. */
function tonight(): Night {
  return night({
    trucks: [
      truck("T1", { passValidUntil: at("00:40") }),
      truck("T2", { rainCleared: true }),
      truck("T3", { rainCleared: true, passValidUntil: at("07:00") }),
      truck("T5"),
    ],
    missions: [
      mission("M1", "T1", "21:30", "01:15"),
      mission("M3", "T3", "20:00", "21:45", { from: "Erie", to: "Cleveland" }),
    ],
    rain: [rain("A", "21:00", "03:00")],
  });
}

function assigned(result: ReturnType<typeof assign>): Night {
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result.night;
}

/** The refusal for M1 (21:30 -> 01:15) once it has started. */
function startedAt(now: string): unknown {
  return plain({
    ok: false,
    reason: "mission-started",
    started: { code: "mission-started", start: at("21:30"), end: at("01:15"), now: at(now) },
  });
}

describe("assign", () => {
  it("moves and shifts the mission and records the original truck and window", () => {
    const after = assigned(assign(tonight(), "M1", "T3"));
    expect(plain(after.missions.find((m) => m.id === "M1"))).toEqual(
      plain(mission("M1", "T3", "22:15", "02:00")),
    );
    expect(plain(after.reassignments)).toEqual(plain([original("M1", "T1", "21:30", "01:15")]));
    expect(verdictOf(after, "M1").status).toBe("reassigned");
  });

  it("returns a new night and leaves the input unchanged", () => {
    const before = deepFreeze(tonight());
    const snapshot = plain(before);
    const after = assigned(assign(before, "M1", "T3"));
    expect(after).not.toBe(before);
    expect(plain(before)).toEqual(snapshot);
  });

  it("a moved mission keeps its original truck and start on later moves", () => {
    const once = assigned(assign(tonight(), "M1", "T3"));
    const twice = assigned(assign(once, "M1", "T2"));
    expect(plain(twice.missions.find((m) => m.id === "M1"))).toEqual(
      plain(mission("M1", "T2", "22:15", "02:00")),
    );
    expect(plain(twice.reassignments)).toEqual(plain([original("M1", "T1", "21:30", "01:15")]));
  });

  it("T1 -> T3 -> T1 at the same time is no longer reassigned", () => {
    const start = night({
      trucks: [truck("T1", { rainCleared: true }), truck("T3", { rainCleared: true })],
      missions: [mission("M1", "T1", "21:30", "01:15")],
    });
    const away = assigned(assign(start, "M1", "T3"));
    expect(verdictOf(away, "M1").status).toBe("reassigned");
    const back = assigned(assign(away, "M1", "T1"));
    expect(back.reassignments).toEqual([]);
    expect(verdictOf(back, "M1").status).toBe("ready");
  });

  it("back on the original truck at a later time is still reassigned", () => {
    const start = night({
      trucks: [truck("T1", { rainCleared: true }), truck("T3", { rainCleared: true })],
      missions: [
        mission("M1", "T1", "21:30", "01:15"),
        mission("M3", "T3", "20:00", "21:45", { from: "Erie", to: "Cleveland" }),
      ],
    });
    const away = assigned(assign(start, "M1", "T3"));
    const back = assigned(assign(away, "M1", "T1"));
    expect(back.missions.find((m) => m.id === "M1")?.start.toString()).toBe(at("22:15").toString());
    expect(plain(back.reassignments)).toEqual(plain([original("M1", "T1", "21:30", "01:15")]));
    expect(verdictOf(back, "M1").status).toBe("reassigned");
  });

  it("suggestions after a move measure delay from the current window", () => {
    const after = assigned(assign(tonight(), "M1", "T3"));
    const result = suggestTrucks(after, "M1");
    const t2 = result.ok ? result.suggestions.find((s) => s.truckId === "T2") : undefined;
    expect(t2?.delay.total("minutes")).toBe(0);
    expect(t2?.start.toString()).toBe(at("22:15").toString());
  });

  it("works for any qualifying truck, not only the top 3", () => {
    const base = tonight();
    const crowded = night({
      ...base,
      trucks: [...base.trucks, ...["Ta", "Tb", "Tc"].map((id) => truck(id, { rainCleared: true }))],
    });
    expect(assign(crowded, "M1", "T3").ok).toBe(true);
  });

  it("refuses an unknown mission", () => {
    expect(assign(tonight(), "M404", "T2")).toEqual({ ok: false, reason: "mission-unknown" });
  });

  it("refuses an unknown truck", () => {
    expect(assign(tonight(), "M1", "T404")).toEqual({ ok: false, reason: "truck-unknown" });
  });

  it("refuses the mission's current truck", () => {
    expect(assign(tonight(), "M1", "T1")).toEqual({ ok: false, reason: "same-truck" });
  });

  it("refuses a truck that could not reach its next mission", () => {
    const base = tonight();
    const busy = night({
      ...base,
      trucks: [...base.trucks, truck("T6", { rainCleared: true })],
      missions: [
        ...base.missions,
        mission("M6", "T6", "02:00", "03:00", { from: "Canton", to: "Erie" }),
      ],
    });
    expect(plain(assign(busy, "M1", "T6"))).toEqual(
      plain({
        ok: false,
        reason: "not-qualified",
        blocking: [
          {
            code: "next-mission-unreachable",
            nextMissionId: "M6",
            from: "Erie",
            to: "Canton",
            gap: Temporal.Duration.from({ minutes: 45 }),
          },
        ],
      }),
    );
  });

  it("refuses a truck that does not qualify, with the reasons", () => {
    expect(plain(assign(tonight(), "M1", "T5"))).toEqual(
      plain({
        ok: false,
        reason: "not-qualified",
        blocking: [
          {
            code: "rain-not-cleared",
            corridor: "A",
            rain: { start: at("21:00"), end: at("03:00") },
          },
        ],
      }),
    );
  });

  describe("a mission that has started", () => {
    it("refuses once it is underway, even for a truck that would qualify", () => {
      expect(plain(assign(night({ ...tonight(), now: at("22:00") }), "M1", "T3"))).toEqual(
        startedAt("22:00"),
      );
    });

    it("counts a mission starting exactly at now as started", () => {
      expect(plain(assign(night({ ...tonight(), now: at("21:30") }), "M1", "T3"))).toEqual(
        startedAt("21:30"),
      );
    });

    it("refuses once it has finished", () => {
      expect(plain(assign(night({ ...tonight(), now: at("02:00") }), "M1", "T3"))).toEqual(
        startedAt("02:00"),
      );
    });

    it("refuses before checking the truck", () => {
      expect(plain(assign(night({ ...tonight(), now: at("22:00") }), "M1", "T404"))).toEqual(
        startedAt("22:00"),
      );
    });

    it("still assigns a minute before it starts", () => {
      expect(assign(night({ ...tonight(), now: at("21:29") }), "M1", "T3").ok).toBe(true);
    });
  });
});
