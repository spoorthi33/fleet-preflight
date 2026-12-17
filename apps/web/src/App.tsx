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
import { Toolbar } from "./ui/Toolbar";
import { TopBar } from "./ui/TopBar";
import { useWide } from "./ui/useWide";
import { WhyPanel } from "./ui/WhyPanel";
import type { View } from "./view";
import { effectiveView } from "./view";

export function App() {
  const [state, setState] = useState(initialBoardState);
  const [view, setView] = useState<View>("timeline");
  const wide = useWide();
  const shown = effectiveView(view, wide);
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
        rainOnCorridorA={state.rainOnCorridorA}
        onRainChange={(on) => setState((current) => setRain(current, on))}
        themeControl={<ThemeControl />}
      />

      <Toolbar
        wide={wide}
        shown={shown}
        onViewChange={setView}
        counts={board.counts}
        refusedCount={board.refused.length}
        hasRain={board.night.rain.length > 0}
      />

      <div className="grid gap-4 px-4 pb-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <main className="flex min-w-0 flex-col gap-3">
          <RefusedNotice refused={board.refused} />

          {shown === "timeline" && (
            <Timeline
              rows={timelineRows(board)}
              rain={board.night.rain}
              span={timelineSpan(demoNightSpan, board.night.missions)}
              now={board.night.now}
              selectedMissionId={state.selectedMissionId}
              onSelect={select}
            />
          )}
          {shown === "list" && (
            <MissionTable
              rows={listRows(board)}
              selectedMissionId={state.selectedMissionId}
              onSelect={select}
            />
          )}
        </main>

        <WhyPanel selected={board.selected} headingRef={panelHeading} onAssign={assignTruck} />
      </div>
    </div>
  );
}
