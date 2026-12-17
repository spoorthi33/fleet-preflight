import type { MissionView } from "../board/board-state";
import { describeReason, describeReassignment } from "../board/describe";
import { formatWindow } from "../board/format";
import { StatusBadge } from "./status";

interface MissionTableProps {
  readonly rows: readonly MissionView[];
  readonly selectedMissionId: string | undefined;
  readonly onSelect: (missionId: string) => void;
}

/** The first thing to know about a mission: its first reason, or where it moved from. */
function firstReason({ mission, verdict, reassignment }: MissionView): string | undefined {
  const reason = verdict.blocking[0] ?? verdict.risks[0];
  if (reason !== undefined) {
    return describeReason(reason, { truckId: mission.truckId });
  }
  return reassignment === undefined ? undefined : describeReassignment(reassignment, mission);
}

/** Every mission, most urgent first. The text alternative to the timeline. */
export function MissionTable({ rows, selectedMissionId, onSelect }: MissionTableProps) {
  return (
    <div className="overflow-x-auto rounded border border-border bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="px-3 py-2 text-left text-xs text-muted">
          Missions, most urgent first
        </caption>
        <thead className="border-y border-border bg-surface-2 text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Status
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Mission
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Truck
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Route
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Time (UTC)
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              First reason
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((view) => {
            const { mission, verdict } = view;
            const selected = mission.id === selectedMissionId;
            const reason = firstReason(view);
            return (
              <tr
                key={mission.id}
                className={`relative border-b border-border last:border-b-0 hover:bg-surface-2 ${
                  selected ? "bg-surface-2 shadow-[inset_3px_0_0_var(--accent)]" : ""
                }`}
              >
                <td className="px-3 py-2 whitespace-nowrap">
                  <StatusBadge status={verdict.status} />
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {/* The button covers the whole row, so a click anywhere on it selects. */}
                  <button
                    type="button"
                    aria-pressed={selected}
                    data-mission={mission.id}
                    onClick={() => onSelect(mission.id)}
                    className="min-h-6 font-semibold after:absolute after:inset-0 after:content-['']"
                  >
                    {mission.id}
                  </button>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{mission.truckId}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {mission.from} → {mission.to}
                </td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                  {formatWindow(mission)}
                </td>
                <td className="px-3 py-2 text-muted">
                  {reason ?? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">None</span>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
