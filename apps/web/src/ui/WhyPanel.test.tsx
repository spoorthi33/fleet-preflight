import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Board } from "../board/board-state";
import { deriveBoard, initialBoardState, selectMission } from "../board/board-state";
import { WhyPanel } from "./WhyPanel";

function render(chosen: Board["selected"]): string {
  const markup = renderToStaticMarkup(
    <WhyPanel selected={chosen} headingRef={{ current: null }} onAssign={() => {}} />,
  );
  return markup
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll(/\s+/g, " ");
}

function selected(missionId: string): NonNullable<Board["selected"]> {
  const chosen = deriveBoard(selectMission(initialBoardState(), missionId)).selected;
  if (chosen === undefined) {
    throw new Error(`${missionId} isn't on the board`);
  }
  return chosen;
}

describe("WhyPanel", () => {
  it("says a finished mission with no reasons ran as planned, in one line", () => {
    const text = render(selected("M-101"));
    expect(text).toContain("Finished at 20:00 as planned, so it can't be moved.");
    expect(text).not.toContain("Nothing stops this mission");
    expect(text).not.toContain("Finished at 20:00, so");
    expect(text).not.toContain("Assign");
  });

  it("says a mission underway with no reasons is running as planned", () => {
    expect(render(selected("M-115"))).toContain(
      "Underway since 19:00 as planned, so it can't be moved.",
    );
  });

  it("keeps a started mission's reasons, then says it can't be moved", () => {
    // No mission on the demo night is both started and blocked, so M-112's view (blocked, two
    // reasons) is shown as if it had started at 21:30 and now were 22:00.
    const blocked = selected("M-112");
    const { start, end } = blocked.view.mission;
    const text = render({
      ...blocked,
      suggestions: [],
      started: { code: "mission-started", start, end, now: start.add({ minutes: 30 }) },
    });
    expect(text).toContain("T-005 isn't cleared for rain.");
    expect(text).toContain("Underway since 21:30, so it can't be moved.");
    expect(text).not.toContain("as planned");
    expect(text).not.toContain("Nothing stops this mission");
    expect(text).not.toContain("Assign");
  });

  it("is unchanged for a mission that hasn't started", () => {
    const text = render(selected("M-112"));
    expect(text).toContain("Trucks that could take it");
    expect(text).not.toContain("can't be moved");
  });
});
