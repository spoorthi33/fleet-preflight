import { useId, useRef } from "react";

import { formatWindow } from "../board/format";
import type { CorridorRow } from "../board/network";
import { useScrollsSideways } from "./useScrollsSideways";

interface CorridorTableProps {
  readonly rows: readonly CorridorRow[];
}

/** Every lane, its missions tonight and the rain forecast: the same facts as the map, as text. */
export function CorridorTable({ rows }: CorridorTableProps) {
  const captionId = useId();
  const box = useRef<HTMLElement>(null);
  const scrolls = useScrollsSideways(box);
  return (
    // Narrow screens scroll the table sideways, and it has no controls, so while it scrolls the box
    // itself takes focus: keyboard users can then scroll it with the arrow keys (axe:
    // scrollable-region-focusable). When it fits, it's no Tab stop. A named section is a region
    // landmark, the usual home for that.
    <section
      ref={box}
      aria-labelledby={captionId}
      // The rule doesn't see the implicit region role, and spelling it out trips no-redundant-roles.
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={scrolls ? 0 : undefined}
      className="overflow-x-auto rounded border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption id={captionId} className="px-3 py-2 text-left text-xs text-muted">
          Corridors and their lanes. A lane runs both ways.
        </caption>
        <thead className="border-y border-border bg-surface-2 text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Corridor
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Lanes (missions tonight)
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Missions tonight
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Rain (UTC)
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.corridor} className="border-b border-border align-top last:border-b-0">
              <th scope="row" className="px-3 py-2 font-semibold">
                {row.corridor}
              </th>
              <td className="px-3 py-2">
                <ul>
                  {row.lanes.map(({ lane, missions }) => (
                    <li key={`${lane.from}-${lane.to}`} className="whitespace-nowrap">
                      {lane.from} – {lane.to}{" "}
                      <span className="text-muted tabular-nums">({missions})</span>
                    </li>
                  ))}
                </ul>
              </td>
              <td className="px-3 py-2 tabular-nums">{row.missions}</td>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                {row.rain.length === 0 ? "None" : row.rain.map(formatWindow).join(", ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
