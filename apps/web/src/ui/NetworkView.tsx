import type { Ref } from "react";

import type { Board } from "../board/board-state";
import { corridorRows, fleetRows } from "../board/network";
import { CorridorTable } from "./CorridorTable";
import { FleetTable } from "./FleetTable";
import { HowJudged } from "./HowJudged";
import { NetworkMapPanel } from "./NetworkMapPanel";

interface NetworkViewProps {
  readonly board: Board;
  readonly selectedMissionId: string | undefined;
  readonly onSelect: (missionId: string) => void;
  /** Focused when the visitor follows "See the network". */
  readonly headingRef: Ref<HTMLHeadingElement>;
}

/** The fleet's terminals, corridors and trucks, as a map and as tables, then the rules. */
export function NetworkView({ board, selectedMissionId, onSelect, headingRef }: NetworkViewProps) {
  return (
    <section aria-labelledby="network-heading" className="flex flex-col gap-4">
      <h2 id="network-heading" ref={headingRef} tabIndex={-1} className="text-base font-semibold">
        The network tonight
      </h2>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded border border-border bg-surface">
          <NetworkMapPanel night={board.night} />
        </div>
        <CorridorTable rows={corridorRows(board.night)} />
      </div>
      <FleetTable
        rows={fleetRows(board)}
        selectedMissionId={selectedMissionId}
        onSelect={onSelect}
      />
      <HowJudged />
    </section>
  );
}
