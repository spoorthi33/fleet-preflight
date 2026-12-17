import { demoNightSpan } from "@fleet-preflight/sim";
import { useRef, useState } from "react";

import {
  addAssignment,
  deriveBoard,
  initialBoardState,
  listRows,
  selectMission,
  setRain,
  timelineRows,
} from "./board/board-state";
import { timelineSpan } from "./board/timeline-scale";
import { MissionTable } from "./ui/MissionTable";
import { RefusedNotice } from "./ui/RefusedNotice";
import { ThemeControl } from "./ui/ThemeControl";
import { Timeline } from "./ui/Timeline";
import { TopBar } from "./ui/TopBar";
import { WhyPanel } from "./ui/WhyPanel";

type View = "timeline" | "list";

const VIEWS: readonly { readonly view: View; readonly label: string }[] = [
  { view: "timeline", label: "Timeline" },
  { view: "list", label: "List" },
];

export function App() {
  const [state, setState] = useState(initialBoardState);
  const [view, setView] = useState<View>("timeline");
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const board = deriveBoard(state);

  const select = (missionId: string) => setState((current) => selectMission(current, missionId));
  const assignTruck = (missionId: string, truckId: string) => {
    setState((current) => addAssignment(current, missionId, truckId));
    // The Assign button goes away with the new suggestions; keep focus in the panel.
    panelHeading.current?.focus();
  };

  return (
    <div className="min-h-screen">
      <TopBar
        span={demoNightSpan}
        now={board.night.now}
        counts={board.counts}
        refusedCount={board.refused.length}
        rainOnCorridorA={state.rainOnCorridorA}
        onRainChange={(on) => setState((current) => setRain(current, on))}
        themeControl={<ThemeControl />}
      />

      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <main className="flex min-w-0 flex-col gap-3">
          <fieldset className="hidden w-fit rounded border border-border bg-surface p-0.5 lg:flex">
            <legend className="sr-only">View</legend>
            {VIEWS.map((each) => (
              <button
                key={each.view}
                type="button"
                aria-pressed={view === each.view}
                onClick={() => setView(each.view)}
                className={`min-h-8 rounded px-3 text-sm ${
                  view === each.view ? "bg-accent font-medium text-surface" : "text-fg"
                }`}
              >
                {each.label}
              </button>
            ))}
          </fieldset>

          <RefusedNotice refused={board.refused} />

          {view === "timeline" && (
            <div className="hidden lg:block">
              <Timeline
                rows={timelineRows(board)}
                rain={board.night.rain}
                span={timelineSpan(demoNightSpan, board.night.missions)}
                now={board.night.now}
                selectedMissionId={state.selectedMissionId}
                onSelect={select}
              />
            </div>
          )}
          {/* Below 1024px the list is the only view. */}
          <div className={view === "timeline" ? "lg:hidden" : ""}>
            <MissionTable
              rows={listRows(board)}
              selectedMissionId={state.selectedMissionId}
              onSelect={select}
            />
          </div>
        </main>

        <WhyPanel selected={board.selected} headingRef={panelHeading} onAssign={assignTruck} />
      </div>
    </div>
  );
}
