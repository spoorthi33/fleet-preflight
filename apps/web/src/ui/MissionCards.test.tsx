import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { BoardState } from "../board/board-state";
import { addAssignment, deriveBoard, initialBoardState, selectMission } from "../board/board-state";
import { describeReason } from "../board/describe";
import { MissionCards } from "./MissionCards";

function render(state: BoardState = initialBoardState()): string {
  return renderToStaticMarkup(
    <MissionCards
      board={deriveBoard(state)}
      readyShown={false}
      onReadyShownChange={() => {}}
      cardButtons={{ current: new Map() }}
      onToggle={() => {}}
      onAssign={() => {}}
    />,
  );
}

/** Visible text: tags removed, the one entity React writes here decoded. */
function text(markup: string): string {
  return markup.replaceAll(/<[^>]+>/g, "").replaceAll("&#x27;", "'");
}

/** Each card button's mission id and aria-expanded, in page order. */
function cards(markup: string): [string, string][] {
  return [
    ...markup.matchAll(/<button[^>]*aria-expanded="(true|false)"[^>]*data-mission="([^"]+)"/g),
  ].map((match) => [match[2] ?? "", match[1] ?? ""]);
}

/** The markup of one card, from its button to the next card or the end. */
function cardMarkup(markup: string, missionId: string): string {
  const start = markup.indexOf(`data-mission="${missionId}"`);
  const next = markup.indexOf("data-mission=", start + 1);
  return markup.slice(start, next === -1 ? undefined : next);
}

describe("MissionCards", () => {
  it("has one h2 per group, most urgent first", () => {
    const headings = [...render().matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((match) =>
      text(match[1] ?? ""),
    );
    expect(headings).toEqual(["Blocked4", "At risk2", "Reassigned1", "8 ready missions · Show"]);
  });

  it("makes every card a button, with only M-112 expanded", () => {
    const found = cards(render());
    expect(found.map(([id]) => id)).toEqual([
      "M-112",
      "M-106",
      "M-116",
      "M-127",
      "M-120",
      "M-109",
      "M-114",
    ]);
    expect(found.filter(([, expanded]) => expanded === "true")).toEqual([["M-112", "true"]]);
  });

  it("names the Ready region by its count, and keeps Show in the button's name", () => {
    const markup = render();
    const ready = markup.slice(markup.lastIndexOf("<section"));
    const labelId = /^<section aria-labelledby="([^"]+)"/.exec(ready)?.[1] ?? "";
    // The label span holds only the count; " · Show" follows it inside the button.
    const label = new RegExp(
      `<span id="${labelId}">(<span[^>]*>\\d+</span>[^<]*)</span> · Show</span></button>`,
    );
    expect(text(label.exec(ready)?.[1] ?? "")).toBe("8 ready missions");
  });

  it("starts with Ready as one collapsed row and no ready cards", () => {
    const markup = render();
    expect(markup).toMatch(/<h2[^>]*><button[^>]*aria-expanded="false"/);
    expect(text(markup)).toContain("8 ready missions · Show");
    expect(markup).not.toContain('data-mission="M-101"');
  });

  it("shows Ready's cards when the selected mission is in it", () => {
    const markup = render(selectMission(initialBoardState(), "M-101"));
    expect(text(markup)).toContain("8 ready missions · Hide");
    expect(cards(markup)).toContainEqual(["M-101", "true"]);
  });

  it("opens M-112 with every reason, the Why panel's wording, and Assign", () => {
    const board = deriveBoard(initialBoardState());
    const view = board.selected?.view;
    if (view === undefined) {
      throw new Error("M-112 should be selected");
    }
    const open = cardMarkup(render(), "M-112");
    for (const reason of [...view.verdict.blocking, ...view.verdict.risks]) {
      expect(text(open)).toContain(describeReason(reason, { truckId: view.mission.truckId }));
    }
    expect(open).toContain("Trucks that could take it");
    expect(open).toContain(">Assign T-014</button>");
  });

  it("shows a reason line only for blocked and at-risk cards", () => {
    const markup = render(selectMission(initialBoardState(), undefined));
    expect(cardMarkup(markup, "M-106")).toContain('data-reason="');
    expect(cardMarkup(markup, "M-120")).toContain('data-reason="');
    expect(cardMarkup(markup, "M-114")).not.toContain('data-reason="');
  });

  it("says where a reassigned mission came from when it is open", () => {
    const state = addAssignment(initialBoardState(), "M-112", "T-014");
    expect(cardMarkup(render(state), "M-112")).toContain("Reassigned from T-005");
  });
});
