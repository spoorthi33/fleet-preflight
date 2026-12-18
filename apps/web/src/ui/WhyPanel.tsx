import type { Ref } from "react";

import type { Board } from "../board/board-state";
import { StatusBadge } from "./status";
import {
  MissionWhere,
  hasReasons,
  needsTruck,
  WhyReassigned,
  WhyReasons,
  WhyStarted,
  WhyTrucks,
} from "./WhyParts";

interface WhyPanelProps {
  readonly selected: Board["selected"];
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly onAssign: (missionId: string, truckId: string) => void;
}

/** The selected mission: its status, every reason, and the trucks that could take it. */
export function WhyPanel({ selected, headingRef, onAssign }: WhyPanelProps) {
  if (selected === undefined) {
    return (
      <aside aria-label="Why" className="rounded border border-border bg-surface p-4 text-sm">
        <p className="text-muted">Select a mission to see why it has its status.</p>
      </aside>
    );
  }
  const { view, suggestions, started } = selected;
  const { mission, verdict } = view;

  return (
    <aside
      aria-labelledby="why-heading"
      className="flex flex-col gap-4 self-start rounded border border-border bg-surface p-4 text-sm lg:sticky lg:top-4"
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <h2 id="why-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
            {mission.id}
          </h2>
          <StatusBadge status={verdict.status} />
        </div>
        <p>
          <MissionWhere mission={mission} />
        </p>
        <WhyReassigned view={view} />
      </div>

      <WhyReasons view={view} started={started} />
      {started !== undefined
        ? hasReasons(view) && <WhyStarted started={started} />
        : needsTruck(view) && (
            <WhyTrucks missionId={mission.id} suggestions={suggestions} onAssign={onAssign} />
          )}
    </aside>
  );
}
