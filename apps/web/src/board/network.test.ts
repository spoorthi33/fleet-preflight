import { corridorOf } from "@fleet-preflight/domain";
import type { Night } from "@fleet-preflight/domain";
import { demoNight } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import { deriveBoard, initialBoardState, setRain } from "./board-state";
import { corridorRows, fleetRows, networkLanes, TERMINAL_POSITIONS } from "./network";

const rainy = demoNight({ rainOnCorridorA: true });
const dry = demoNight({ rainOnCorridorA: false });

describe("networkLanes", () => {
  it("draws every lane of the night, so every corridor in the lanes is on the map", () => {
    const drawn = networkLanes(rainy);
    expect(drawn.map((each) => each.lane)).toEqual(rainy.lanes);
    expect(new Set(drawn.map((each) => each.lane.corridor))).toEqual(
      new Set(rainy.lanes.map((lane) => lane.corridor)),
    );
  });

  it("puts both ends of each lane at its terminals' places", () => {
    for (const { lane, fromAt, toAt } of networkLanes(rainy)) {
      expect(fromAt).toEqual(TERMINAL_POSITIONS[lane.from]);
      expect(toAt).toEqual(TERMINAL_POSITIONS[lane.to]);
    }
  });

  it("counts each mission on its lane, in either direction", () => {
    const counts = networkLanes(rainy).map(
      ({ lane, missions }) => `${lane.from}-${lane.to} ${lane.corridor} ${missions}`,
    );
    expect(counts).toEqual([
      "Larkfield-Stonebridge A 6",
      "Willowmere-Pinecrest B 2",
      "Stonebridge-Kettle Rock C 2",
      "Kettle Rock-Pinecrest D 2",
      "Kettle Rock-Willowmere D 1",
      "Willowmere-Larkfield E 2",
    ]);
    const total = networkLanes(rainy).reduce((sum, each) => sum + each.missions, 0);
    expect(total).toBe(rainy.missions.length);
  });

  it("marks rain only on corridor A's lane, and only with rain on", () => {
    const rained = networkLanes(rainy).filter((each) => each.rain.length > 0);
    expect(rained.map((each) => each.lane.corridor)).toEqual(["A"]);
    expect(networkLanes(dry).every((each) => each.rain.length === 0)).toBe(true);
  });

  it("follows a changed night", () => {
    const night: Night = {
      ...rainy,
      lanes: [...rainy.lanes, { from: "Larkfield", to: "Pinecrest", corridor: "B" }],
      missions: rainy.missions.filter((mission) => mission.id !== "M-101"),
    };
    const drawn = networkLanes(night);
    expect(drawn).toHaveLength(7);
    expect(drawn[0]?.missions).toBe(5);
    expect(drawn[6]?.missions).toBe(0);
  });
});

describe("corridorRows", () => {
  it("has one row per corridor, A to E, with its lanes and total missions", () => {
    const rows = corridorRows(rainy);
    expect(rows.map((row) => `${row.corridor} ${row.lanes.length} ${row.missions}`)).toEqual([
      "A 1 6",
      "B 1 2",
      "C 1 2",
      "D 2 3",
      "E 1 2",
    ]);
  });

  it("counts the same missions as the domain's corridorOf", () => {
    for (const row of corridorRows(rainy)) {
      const expected = rainy.missions.filter(
        (mission) => corridorOf(rainy, mission.from, mission.to) === row.corridor,
      ).length;
      expect(row.missions).toBe(expected);
    }
  });

  it("gives each lane its own count, as on the map", () => {
    const d = corridorRows(rainy).find((row) => row.corridor === "D");
    expect(d?.lanes.map((each) => `${each.lane.from}-${each.lane.to} ${each.missions}`)).toEqual([
      "Kettle Rock-Pinecrest 2",
      "Kettle Rock-Willowmere 1",
    ]);
  });

  it("carries the rain forecast for its corridor", () => {
    expect(corridorRows(rainy).map((row) => row.rain.length)).toEqual([1, 0, 0, 0, 0]);
    expect(corridorRows(dry).every((row) => row.rain.length === 0)).toBe(true);
  });
});

describe("fleetRows", () => {
  const board = deriveBoard(initialBoardState());

  it("has every truck, in the night's order", () => {
    expect(fleetRows(board).map((row) => row.truck.id)).toEqual(
      board.night.trucks.map((truck) => truck.id),
    );
  });

  it("lists each truck's missions by start time, with their verdicts", () => {
    const t003 = fleetRows(board).find((row) => row.truck.id === "T-003");
    expect(t003?.missions.map((view) => `${view.mission.id} ${view.verdict.status}`)).toEqual([
      "M-115 ready",
      "M-116 blocked",
      "M-109 at-risk",
    ]);
  });

  it("gives the idle spare no missions", () => {
    expect(fleetRows(board).find((row) => row.truck.id === "T-014")?.missions).toEqual([]);
  });

  it("follows the rain switch", () => {
    const dryBoard = deriveBoard(setRain(initialBoardState(), false));
    const t003 = fleetRows(dryBoard).find((row) => row.truck.id === "T-003");
    expect(t003?.missions.map((view) => view.verdict.status)).toEqual(["ready", "ready", "ready"]);
  });
});
