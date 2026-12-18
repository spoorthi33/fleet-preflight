// What the tests expect, worked out from the same code the board runs, so no mission, truck or
// terminal name is written into a test and renames in the demo night don't break them.

import type { Status } from "@fleet-preflight/domain";

import {
  deriveBoard,
  initialBoardState,
  listRows,
  selectMission,
  setRain,
  STATUSES,
  timelineRows,
} from "../src/board/board-state";
import { statusLabel } from "../src/board/describe";
import { formatWindow } from "../src/board/format";

export function boardWithRain(rainOnCorridorA: boolean) {
  return deriveBoard(setRain(initialBoardState(), rainOnCorridorA));
}

/** The first blocked mission, most urgent first, with a truck that could take it. */
export function blockedWithSuggestion() {
  const board = boardWithRain(true);
  for (const row of listRows(board)) {
    if (row.verdict.status !== "blocked") {
      continue;
    }
    const selected = deriveBoard(selectMission(initialBoardState(), row.mission.id)).selected;
    const first = selected?.suggestions[0];
    if (first !== undefined) {
      return {
        missionId: row.mission.id,
        from: row.mission.from,
        to: row.mission.to,
        time: formatWindow(row.mission),
        originalTruckId: row.mission.truckId,
        truckId: first.truckId,
      };
    }
  }
  throw new Error("The demo night has no blocked mission that another truck could take");
}

/** The last Ready mission in the list, far down the phone's cards. */
export function lastReady() {
  const ready = listRows(boardWithRain(true)).filter((row) => row.verdict.status === "ready");
  const last = ready.at(-1);
  if (last === undefined) {
    throw new Error("The demo night has no ready mission");
  }
  return { missionId: last.mission.id, truckId: last.mission.truckId };
}

/** The mission selected when the board opens. */
export function firstSelected() {
  const selected = boardWithRain(true).selected;
  if (selected === undefined) {
    throw new Error("The board opens with no mission selected");
  }
  return selected.view.mission.id;
}

/** "4 Blocked", one entry per status in the toolbar's order. */
export function countLines(counts: Readonly<Record<Status, number>>): string[] {
  return STATUSES.map((status) => `${counts[status]}${statusLabel(status)}`);
}

/**
 * A mission that isn't selected when the board opens, near the top of the screen: on the timeline's
 * first rows on desktop, or the first cards on a phone.
 */
export function unselectedNearTop(layout: "timeline" | "cards"): string {
  const board = boardWithRain(true);
  const selected = firstSelected();
  const ids =
    layout === "timeline"
      ? timelineRows(board).flatMap((row) => row.bars.map((bar) => bar.view.mission.id))
      : listRows(board).map((row) => row.mission.id);
  const id = ids.find((each) => each !== selected);
  if (id === undefined) {
    throw new Error("The demo night has only one mission");
  }
  return id;
}
