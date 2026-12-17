import { statusLabel } from "../board/describe";
import { formatDayTime } from "../board/format";
import type { FleetRow } from "../board/network";
import { StatusShape } from "./status";

interface FleetTableProps {
  readonly rows: readonly FleetRow[];
  readonly selectedMissionId: string | undefined;
  readonly onSelect: (missionId: string) => void;
}

/**
 * Every truck, what it is cleared for, and its missions tonight. A mission opens in the Why panel,
 * or below 1024px as its card in the List.
 */
export function FleetTable({ rows, selectedMissionId, onSelect }: FleetTableProps) {
  return (
    <div className="overflow-x-auto rounded border border-border bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="px-3 py-2 text-left text-xs text-muted">
          The fleet tonight. Select a mission to see why it has its status.
        </caption>
        <thead className="border-y border-border bg-surface-2 text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Truck
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Rain-cleared
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Pass valid until (UTC)
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Starts at
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Tonight's missions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ truck, missions }) => (
            <tr key={truck.id} className="border-b border-border last:border-b-0">
              <th scope="row" className="px-3 py-2 font-semibold whitespace-nowrap">
                {truck.id}
              </th>
              <td className="px-3 py-2">{truck.rainCleared ? "Yes" : "No"}</td>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                {formatDayTime(truck.passValidUntil)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap">{truck.startTerminal}</td>
              <td className="px-3 py-1.5">
                {missions.length === 0 ? (
                  <span className="text-muted">None</span>
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {missions.map(({ mission, verdict }) => {
                      const selected = mission.id === selectedMissionId;
                      return (
                        <li key={mission.id}>
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={() => onSelect(mission.id)}
                            className={`flex min-h-7 items-center gap-1.5 rounded border px-2 text-xs font-semibold whitespace-nowrap hover:bg-surface-2 ${
                              selected
                                ? "border-accent bg-surface-2 ring-1 ring-accent"
                                : "border-border"
                            }`}
                          >
                            <StatusShape status={verdict.status} size={10} />
                            {mission.id}
                            <span className="font-normal text-muted">
                              {statusLabel(verdict.status)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
