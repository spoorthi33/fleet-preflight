// What the board shows, as plain functions: no React. The night always comes from the demo night
// and the domain rules; the board only remembers the switches and the dispatcher's assignments.

import type {
  Assignment,
  Mission,
  MissionStarted,
  Night,
  Reassignment,
  Status,
  Suggestion,
  Truck,
  Verdict,
} from "@fleet-preflight/domain";
import {
  assign,
  corridorOf,
  evaluateNight,
  overlaps,
  suggestTrucks,
} from "@fleet-preflight/domain";
import { demoNight } from "@fleet-preflight/sim";

/** A dispatcher's request to move a mission to a truck. */
export interface Reassign {
  readonly missionId: string;
  readonly truckId: string;
}

export interface BoardState {
  readonly rainOnCorridorA: boolean;
  /** Every Assign click, in order. Kept even when one can't be applied to the current night. */
  readonly assignments: readonly Reassign[];
  readonly selectedMissionId: string | undefined;
}

type Refusal = Exclude<Assignment, { readonly ok: true }>;

export interface RefusedReassign {
  readonly assignment: Reassign;
  /** Its place in the board's assignments, counted from 0. */
  readonly position: number;
  readonly refusal: Refusal;
}

/** One mission as the board shows it. */
export interface MissionView {
  readonly mission: Mission;
  readonly verdict: Verdict;
  /** Where the mission was planned before it was first moved tonight, if it was. */
  readonly reassignment: Reassignment | undefined;
}

export interface Board {
  readonly night: Night;
  /** In the night's order. */
  readonly missions: readonly MissionView[];
  readonly refused: readonly RefusedReassign[];
  readonly counts: Readonly<Record<Status, number>>;
  readonly selected:
    | {
        readonly view: MissionView;
        /** Empty when the mission has started. */
        readonly suggestions: readonly Suggestion[];
        /** Set when the mission has started, so it can't be moved. */
        readonly started: MissionStarted | undefined;
      }
    | undefined;
}

/** A mission's bar on the timeline. */
export interface TimelineBar {
  readonly view: MissionView;
  /** A rain window on the mission's corridor overlaps it, whatever truck runs it. */
  readonly inRain: boolean;
}

/** A truck's row on the timeline: its missions by start time. */
export interface TruckRow {
  readonly truck: Truck;
  readonly bars: readonly TimelineBar[];
}

/** Most urgent first. */
export const STATUSES: readonly Status[] = ["blocked", "at-risk", "reassigned", "ready"];

const FIRST_SELECTED = "M-112";

export function initialBoardState(): BoardState {
  return { rainOnCorridorA: true, assignments: [], selectedMissionId: FIRST_SELECTED };
}

export function setRain(state: BoardState, rainOnCorridorA: boolean): BoardState {
  return { ...state, rainOnCorridorA };
}

/** `undefined` clears the selection, as when the open phone card is closed. */
export function selectMission(state: BoardState, missionId: string | undefined): BoardState {
  return { ...state, selectedMissionId: missionId };
}

export function addAssignment(state: BoardState, missionId: string, truckId: string): BoardState {
  return { ...state, assignments: [...state.assignments, { missionId, truckId }] };
}

/**
 * Applies the assignments in order through `assign`. One that is refused is reported and skipped;
 * the rest go on from the night as it was.
 */
export function replay(
  night: Night,
  assignments: readonly Reassign[],
): { readonly night: Night; readonly refused: readonly RefusedReassign[] } {
  let current = night;
  const refused: RefusedReassign[] = [];
  for (const [position, assignment] of assignments.entries()) {
    const result = assign(current, assignment.missionId, assignment.truckId);
    if (result.ok) {
      current = result.night;
    } else {
      refused.push({ assignment, position, refusal: result });
    }
  }
  return { night: current, refused };
}

function missionViews(night: Night): MissionView[] {
  const verdicts = evaluateNight(night);
  return night.missions.map((mission, index) => {
    const verdict = verdicts[index];
    if (verdict?.missionId !== mission.id) {
      throw new Error("evaluateNight must return one verdict per mission, in the night's order");
    }
    const reassignment = night.reassignments.find((record) => record.missionId === mission.id);
    return { mission, verdict, reassignment };
  });
}

function countByStatus(views: readonly MissionView[]): Record<Status, number> {
  const counts: Record<Status, number> = { blocked: 0, "at-risk": 0, reassigned: 0, ready: 0 };
  for (const view of views) {
    counts[view.verdict.status] += 1;
  }
  return counts;
}

/** Everything the board shows for this state. */
export function deriveBoard(state: BoardState): Board {
  const { night, refused } = replay(
    demoNight({ rainOnCorridorA: state.rainOnCorridorA }),
    state.assignments,
  );
  const missions = missionViews(night);
  const view = missions.find((each) => each.mission.id === state.selectedMissionId);
  let selected: Board["selected"];
  if (view !== undefined) {
    const result = suggestTrucks(night, view.mission.id);
    selected = {
      view,
      suggestions: result.ok ? result.suggestions : [],
      started: !result.ok && result.reason === "mission-started" ? result.started : undefined,
    };
  }
  return { night, missions, refused, counts: countByStatus(missions), selected };
}

function byStart(a: MissionView, b: MissionView): number {
  return (
    Temporal.Instant.compare(a.mission.start, b.mission.start) ||
    (a.mission.id < b.mission.id ? -1 : a.mission.id > b.mission.id ? 1 : 0)
  );
}

function byUrgency(a: MissionView, b: MissionView): number {
  return STATUSES.indexOf(a.verdict.status) - STATUSES.indexOf(b.verdict.status) || byStart(a, b);
}

/** The mission table: blocked, at risk, reassigned, ready, then by start time and id. */
export function listRows(board: Board): readonly MissionView[] {
  return board.missions.toSorted(byUrgency);
}

/** One status group in the phone list. */
export interface MissionGroup {
  readonly status: Status;
  /** By start time, then id. */
  readonly missions: readonly MissionView[];
  /** Shown as one row with a count instead of its cards. Only Ready can be. */
  readonly collapsed: boolean;
}

/**
 * The phone list: one group per status, most urgent first, empty groups left out. Ready is
 * collapsed unless the dispatcher opened it or the selected mission is in it.
 */
export function missionGroups(
  board: Board,
  { readyShown }: { readonly readyShown: boolean },
): readonly MissionGroup[] {
  const selectedStatus = board.selected?.view.verdict.status;
  return STATUSES.map((status) => ({
    status,
    missions: board.missions.filter((view) => view.verdict.status === status).toSorted(byStart),
    collapsed: status === "ready" && !readyShown && selectedStatus !== "ready",
  })).filter((group) => group.missions.length > 0);
}

function isInRain(night: Night, mission: Mission): boolean {
  const corridor = corridorOf(night, mission.from, mission.to);
  return night.rain.some((window) => window.corridor === corridor && overlaps(window, mission));
}

/** One row per truck, in the night's order. Rain is drawn once in the header, not per row. */
export function timelineRows(board: Board): readonly TruckRow[] {
  return board.night.trucks.map((truck) => ({
    truck,
    bars: board.missions
      .filter((view) => view.mission.truckId === truck.id)
      .toSorted((a, b) => Temporal.Instant.compare(a.mission.start, b.mission.start))
      .map((view) => ({ view, inRain: isInRain(board.night, view.mission) })),
  }));
}

/** What the phone list has open: the selected mission's card, and whether Ready was opened. */
export interface PhoneList {
  readonly selectedMissionId: string | undefined;
  readonly readyShown: boolean;
}

function readyHoldsSelection(board: Board): boolean {
  return board.selected?.view.verdict.status === "ready";
}

/**
 * Tapping a card opens it, or closes it if it is the open one. If Ready was open only because it
 * held the selection, it stays open, so cards don't vanish from under the user.
 */
export function toggleCard(board: Board, readyShown: boolean, missionId: string): PhoneList {
  const openId = board.selected?.view.mission.id;
  return {
    selectedMissionId: missionId === openId ? undefined : missionId,
    readyShown: readyShown || readyHoldsSelection(board),
  };
}

/** Show or Hide on Ready. Hide also closes the open card if it is in Ready. */
export function toggleReady(board: Board, readyShown: boolean): PhoneList {
  const openId = board.selected?.view.mission.id;
  if (!readyShown && !readyHoldsSelection(board)) {
    return { selectedMissionId: openId, readyShown: true };
  }
  return { selectedMissionId: readyHoldsSelection(board) ? undefined : openId, readyShown: false };
}
