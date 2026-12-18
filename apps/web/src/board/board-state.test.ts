import type { Status } from "@fleet-preflight/domain";
import { evaluateNight } from "@fleet-preflight/domain";
import { demoNight, demoNightSpan } from "@fleet-preflight/sim";
import { describe, expect, it } from "vitest";

import type { Board, BoardState } from "./board-state";
import {
  addAssignment,
  deriveBoard,
  initialBoardState,
  listRows,
  missionGroups,
  replay,
  selectMission,
  setRain,
  timelineRows,
  toggleCard,
  toggleReady,
} from "./board-state";

function statusOf(board: Board, missionId: string): Status | undefined {
  return board.missions.find((view) => view.mission.id === missionId)?.verdict.status;
}

function truckOf(board: Board, missionId: string): string | undefined {
  return board.missions.find((view) => view.mission.id === missionId)?.mission.truckId;
}

// M-101 finished at 20:00, so it can't be moved at the board's 20:40.
const STARTED = { missionId: "M-101", truckId: "T-004" } as const;

// Seen at 17:59, before any mission starts: works with rain off; with rain on, T-008's moved window
// runs into the rain on corridor A.
const RAIN_SENSITIVE = { missionId: "M-101", truckId: "T-008" } as const;
function beforeTheNight(rainOnCorridorA: boolean) {
  return { ...demoNight({ rainOnCorridorA }), now: demoNightSpan.start.subtract({ minutes: 1 }) };
}

describe("initialBoardState", () => {
  it("opens with rain on, nothing assigned and M-112 selected", () => {
    expect(initialBoardState()).toEqual({
      rainOnCorridorA: true,
      assignments: [],
      selectedMissionId: "M-112",
    });
  });

  it("shows the demo night judged by the rules", () => {
    const board = deriveBoard(initialBoardState());
    expect(board.night).toEqual(demoNight({ rainOnCorridorA: true }));
    expect(board.missions.map((view) => view.verdict)).toEqual(evaluateNight(board.night));
    expect(board.counts).toEqual({ blocked: 4, "at-risk": 2, reassigned: 1, ready: 8 });
    expect(board.refused).toEqual([]);
  });

  it("reads 1 blocked, 1 at risk, 1 reassigned, 12 ready with rain off", () => {
    const board = deriveBoard(setRain(initialBoardState(), false));
    expect(board.counts).toEqual({ blocked: 1, "at-risk": 1, reassigned: 1, ready: 12 });
  });

  it("suggests trucks for M-112, T-014 first", () => {
    const board = deriveBoard(initialBoardState());
    expect(board.selected?.view.mission.id).toBe("M-112");
    expect(board.selected?.suggestions[0]?.truckId).toBe("T-014");
    expect(board.selected?.suggestions.length).toBeLessThanOrEqual(3);
    expect(board.selected?.started).toBeUndefined();
  });

  it("suggests no trucks for a mission that has started, and says when it started", () => {
    const night = demoNight({ rainOnCorridorA: true });
    for (const missionId of ["M-101", "M-115"]) {
      const board = deriveBoard(selectMission(initialBoardState(), missionId));
      const mission = night.missions.find((each) => each.id === missionId);
      expect(board.selected?.suggestions).toEqual([]);
      expect(board.selected?.started).toEqual({
        code: "mission-started",
        start: mission?.start,
        end: mission?.end,
        now: night.now,
      });
    }
  });
});

describe("assignments", () => {
  it("moves M-112 to T-014 and records where it came from", () => {
    const board = deriveBoard(addAssignment(initialBoardState(), "M-112", "T-014"));
    expect(truckOf(board, "M-112")).toBe("T-014");
    expect(statusOf(board, "M-112")).toBe("reassigned");
    const view = board.missions.find((each) => each.mission.id === "M-112");
    expect(view?.reassignment?.originalTruckId).toBe("T-005");
    expect(board.counts).toEqual({ blocked: 3, "at-risk": 2, reassigned: 2, ready: 8 });
  });

  it("keeps the assignments when the rain is flipped", () => {
    const assigned = addAssignment(initialBoardState(), "M-112", "T-014");
    const off = setRain(assigned, false);
    const onAgain = setRain(off, true);
    expect(off.assignments).toEqual(assigned.assignments);
    expect(onAgain).toEqual(assigned);
    expect(truckOf(deriveBoard(off), "M-112")).toBe("T-014");
    expect(truckOf(deriveBoard(onAgain), "M-112")).toBe("T-014");
  });

  it("reports an assignment for a mission that has started, and keeps it in the state", () => {
    const state = addAssignment(initialBoardState(), STARTED.missionId, STARTED.truckId);
    const board = deriveBoard(state);
    expect(state.assignments).toEqual([STARTED]);
    expect(truckOf(board, "M-101")).toBe("T-005");
    expect(board.counts).toEqual(deriveBoard(initialBoardState()).counts);
    expect(
      board.refused.map((each) => [each.position, each.assignment, each.refusal.reason]),
    ).toEqual([[0, STARTED, "mission-started"]]);
  });

  it("reports an assignment the rain makes impossible", () => {
    const rainOff = replay(beforeTheNight(false), [RAIN_SENSITIVE]);
    expect(rainOff.refused).toEqual([]);
    expect(rainOff.night.missions.find((each) => each.id === "M-101")?.truckId).toBe("T-008");

    const rainOn = replay(beforeTheNight(true), [RAIN_SENSITIVE]);
    expect(rainOn.night.missions.find((each) => each.id === "M-101")?.truckId).toBe("T-005");
    expect(rainOn.refused).toHaveLength(1);
    const [refused] = rainOn.refused;
    expect(refused?.assignment).toEqual(RAIN_SENSITIVE);
    expect(refused?.refusal.reason).toBe("not-qualified");
    expect(
      refused?.refusal.reason === "not-qualified" &&
        refused.refusal.blocking.map((reason) => reason.code),
    ).toEqual(["rain-not-cleared"]);
  });

  it("goes on with the later assignments after a refusal", () => {
    const night = demoNight({ rainOnCorridorA: true });
    const result = replay(night, [
      { missionId: "M-112", truckId: "T-005" },
      STARTED,
      { missionId: "M-112", truckId: "T-014" },
    ]);
    expect(
      result.refused.map((each) => [each.position, each.assignment, each.refusal.reason]),
    ).toEqual([
      [0, { missionId: "M-112", truckId: "T-005" }, "same-truck"],
      [1, STARTED, "mission-started"],
    ]);
    expect(result.night.missions.find((each) => each.id === "M-112")?.truckId).toBe("T-014");
  });

  it("never changes the night it replays onto", () => {
    const night = demoNight({ rainOnCorridorA: true });
    replay(night, [{ missionId: "M-112", truckId: "T-014" }]);
    expect(night).toEqual(demoNight({ rainOnCorridorA: true }));
  });
});

describe("selectMission", () => {
  it("changes the suggestions but no verdict", () => {
    const state: BoardState = addAssignment(initialBoardState(), "M-112", "T-014");
    const before = deriveBoard(state);
    const after = deriveBoard(selectMission(state, "M-106"));
    expect(after.missions).toEqual(before.missions);
    expect(after.counts).toEqual(before.counts);
    expect(after.selected?.view.mission.id).toBe("M-106");
  });

  it("clears the selection", () => {
    const state = selectMission(initialBoardState(), undefined);
    expect(state.selectedMissionId).toBeUndefined();
    expect(deriveBoard(state).selected).toBeUndefined();
  });

  it("selects nothing for an unknown mission", () => {
    expect(deriveBoard(selectMission(initialBoardState(), "M-999")).selected).toBeUndefined();
  });
});

describe("listRows", () => {
  it("puts blocked first, then at risk, reassigned and ready, each by start time", () => {
    const rows = listRows(deriveBoard(initialBoardState()));
    expect(rows.map((view) => [view.verdict.status, view.mission.id])).toEqual([
      ["blocked", "M-112"],
      ["blocked", "M-106"],
      ["blocked", "M-116"],
      ["blocked", "M-127"],
      ["at-risk", "M-120"],
      ["at-risk", "M-109"],
      ["reassigned", "M-114"],
      ["ready", "M-101"],
      ["ready", "M-104"],
      ["ready", "M-125"],
      ["ready", "M-115"],
      ["ready", "M-118"],
      ["ready", "M-119"],
      ["ready", "M-123"],
      ["ready", "M-121"],
    ]);
  });

  it("breaks a tie on start time by mission id", () => {
    const rows = listRows(deriveBoard(setRain(initialBoardState(), false)));
    const at1900 = rows.filter(
      (view) => view.mission.id === "M-115" || view.mission.id === "M-118",
    );
    expect(at1900.map((view) => view.mission.id)).toEqual(["M-115", "M-118"]);
  });
});

function groupShape(board: Board, readyShown = false) {
  return missionGroups(board, { readyShown }).map((group) => ({
    status: group.status,
    collapsed: group.collapsed,
    ids: group.missions.map((view) => view.mission.id),
  }));
}
describe("missionGroups", () => {
  it("groups the opening night most urgent first, by start time, with Ready collapsed", () => {
    expect(groupShape(deriveBoard(initialBoardState()))).toEqual([
      { status: "blocked", collapsed: false, ids: ["M-112", "M-106", "M-116", "M-127"] },
      { status: "at-risk", collapsed: false, ids: ["M-120", "M-109"] },
      { status: "reassigned", collapsed: false, ids: ["M-114"] },
      {
        status: "ready",
        collapsed: true,
        ids: ["M-101", "M-104", "M-125", "M-115", "M-118", "M-119", "M-123", "M-121"],
      },
    ]);
  });

  it("orders each group by start time, then id", () => {
    for (const rain of [true, false]) {
      for (const group of missionGroups(deriveBoard(setRain(initialBoardState(), rain)), {
        readyShown: true,
      })) {
        const sorted = group.missions.toSorted(
          (a, b) =>
            Temporal.Instant.compare(a.mission.start, b.mission.start) ||
            (a.mission.id < b.mission.id ? -1 : a.mission.id > b.mission.id ? 1 : 0),
        );
        expect(group.missions).toEqual(sorted);
        expect(group.missions.every((view) => view.verdict.status === group.status)).toBe(true);
      }
    }
  });

  it("opens Ready when asked", () => {
    const groups = missionGroups(deriveBoard(initialBoardState()), { readyShown: true });
    expect(groups.find((group) => group.status === "ready")?.collapsed).toBe(false);
  });

  it("opens Ready while the selected mission is in it", () => {
    const state = selectMission(initialBoardState(), "M-101");
    const groups = missionGroups(deriveBoard(state), { readyShown: false });
    expect(groups.find((group) => group.status === "ready")?.collapsed).toBe(false);
  });

  it("keeps Ready collapsed with nothing selected", () => {
    const groups = missionGroups(deriveBoard(selectMission(initialBoardState(), undefined)), {
      readyShown: false,
    });
    expect(groups.find((group) => group.status === "ready")?.collapsed).toBe(true);
  });

  it("leaves out empty groups and shows every mission once", () => {
    for (const rain of [true, false]) {
      const board = deriveBoard(setRain(initialBoardState(), rain));
      const groups = missionGroups(board, { readyShown: false });
      expect(groups.every((group) => group.missions.length > 0)).toBe(true);
      const ids = groups.flatMap((group) => group.missions.map((view) => view.mission.id));
      expect(ids.toSorted()).toEqual(board.missions.map((view) => view.mission.id).toSorted());
    }
  });

  it("moves M-112 to Reassigned after it is assigned to T-014", () => {
    const board = deriveBoard(addAssignment(initialBoardState(), "M-112", "T-014"));
    const groups = missionGroups(board, { readyShown: false });
    expect(groups.map((group) => [group.status, group.missions.length])).toEqual([
      ["blocked", 3],
      ["at-risk", 2],
      ["reassigned", 2],
      ["ready", 8],
    ]);
    expect(
      groups
        .find((group) => group.status === "reassigned")
        ?.missions.map((view) => view.mission.id),
    ).toContain("M-112");
  });
});

describe("toggleCard", () => {
  const board = deriveBoard(initialBoardState());

  it("opens another card", () => {
    expect(toggleCard(board, false, "M-106")).toEqual({
      selectedMissionId: "M-106",
      readyShown: false,
    });
  });

  it("closes the open card", () => {
    expect(toggleCard(board, false, "M-112")).toEqual({
      selectedMissionId: undefined,
      readyShown: false,
    });
  });

  it("keeps Ready open when its open card closes", () => {
    const onReady = deriveBoard(selectMission(initialBoardState(), "M-101"));
    expect(toggleCard(onReady, false, "M-101")).toEqual({
      selectedMissionId: undefined,
      readyShown: true,
    });
  });

  it("keeps Ready open when the selection moves out of it", () => {
    const onReady = deriveBoard(selectMission(initialBoardState(), "M-101"));
    expect(toggleCard(onReady, false, "M-106")).toEqual({
      selectedMissionId: "M-106",
      readyShown: true,
    });
  });
});

describe("toggleReady", () => {
  it("shows Ready and keeps the selection", () => {
    expect(toggleReady(deriveBoard(initialBoardState()), false)).toEqual({
      selectedMissionId: "M-112",
      readyShown: true,
    });
  });

  it("hides Ready and keeps a selection outside it", () => {
    expect(toggleReady(deriveBoard(initialBoardState()), true)).toEqual({
      selectedMissionId: "M-112",
      readyShown: false,
    });
  });

  it("hides Ready and closes the open card inside it", () => {
    const onReady = deriveBoard(selectMission(initialBoardState(), "M-101"));
    for (const readyShown of [true, false]) {
      expect(toggleReady(onReady, readyShown)).toEqual({
        selectedMissionId: undefined,
        readyShown: false,
      });
    }
  });
});

describe("timelineRows", () => {
  it("has one row per truck with its missions by start time", () => {
    const rows = timelineRows(deriveBoard(initialBoardState()));
    expect(rows.map((row) => row.truck.id)).toEqual(
      demoNight({ rainOnCorridorA: true }).trucks.map((truck) => truck.id),
    );
    const t005 = rows.find((row) => row.truck.id === "T-005");
    expect(t005?.bars.map((bar) => bar.view.mission.id)).toEqual(["M-101", "M-112"]);
  });

  it("marks only the corridor A bars that overlap the rain as in rain", () => {
    const inRain = timelineRows(deriveBoard(initialBoardState()))
      .flatMap((row) => row.bars)
      .filter((bar) => bar.inRain)
      .map((bar) => bar.view.mission.id)
      .toSorted();
    // Not M-101 (corridor A, ends 20:00), M-109 (corridor A, starts 03:15 as the rain stops),
    // or M-121 (T-001 like M-106, but corridor C).
    expect(inRain).toEqual(["M-106", "M-112", "M-116", "M-127"]);
  });

  it("keeps a bar in the rain when a rain-cleared truck takes it", () => {
    const board = deriveBoard(addAssignment(initialBoardState(), "M-112", "T-014"));
    const t014 = timelineRows(board).find((row) => row.truck.id === "T-014");
    expect(t014?.bars.map((bar) => [bar.view.mission.id, bar.inRain])).toEqual([["M-112", true]]);
  });

  it("marks nothing when it doesn't rain", () => {
    const dry = timelineRows(deriveBoard(setRain(initialBoardState(), false)));
    expect(dry.flatMap((row) => row.bars).filter((bar) => bar.inRain)).toEqual([]);
  });
});
