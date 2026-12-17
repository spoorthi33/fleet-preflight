import type { Night, Terminal } from "@fleet-preflight/domain";
import { useId } from "react";

import { formatWindow } from "../board/format";
import type { NetworkLane, Point } from "../board/network";
import { MAP_SIZE, networkLanes, terminalsOf, TERMINAL_POSITIONS } from "../board/network";

interface NetworkMapProps {
  readonly night: Night;
}

const CENTER = { x: MAP_SIZE.width / 2, y: MAP_SIZE.height / 2 };

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** A point `distance` away from the lane's midpoint, at right angles to it, away from the center. */
function besideLane({ fromAt, toAt }: NetworkLane, distance: number): Point {
  const middle = midpoint(fromAt, toAt);
  const length = Math.hypot(toAt.x - fromAt.x, toAt.y - fromAt.y) || 1;
  const normal = { x: -(toAt.y - fromAt.y) / length, y: (toAt.x - fromAt.x) / length };
  const outward = (middle.x - CENTER.x) * normal.x + (middle.y - CENTER.y) * normal.y >= 0 ? 1 : -1;
  return {
    x: middle.x + normal.x * distance * outward,
    y: middle.y + normal.y * distance * outward,
  };
}

/**
 * Terminal names sit above the terminals in the top half, including the middle, where lanes leave
 * downwards, and below them in the bottom half.
 */
function labelY(terminal: Terminal): number {
  const { y } = TERMINAL_POSITIONS[terminal];
  return y <= CENTER.y ? y - 15 : y + 26;
}

/**
 * The fleet's network as a schematic, not a map: the places are invented. Every fact on it is also
 * in the corridors table, so the picture is never the only way to read it.
 */
export function NetworkMap({ night }: NetworkMapProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const hatchId = `${id}-hatch`;
  const lanes = networkLanes(night);
  const terminals = terminalsOf(night);
  const corridors = [...new Set(night.lanes.map((lane) => lane.corridor))].toSorted();

  return (
    <svg
      role="img"
      aria-labelledby={titleId}
      aria-describedby={descId}
      viewBox={`0 0 ${MAP_SIZE.width} ${MAP_SIZE.height}`}
      className="mx-auto h-auto w-full max-w-[25rem] text-fg"
    >
      <title id={titleId}>Network map</title>
      <desc id={descId}>
        {`Schematic, not to scale: ${terminals.length} terminals joined by ${lanes.length} lanes over corridors ${corridors.join(", ")}. The corridors table lists every lane, its missions tonight and any rain.`}
      </desc>
      <defs>
        {/* Same stripes as the rain-hatch bars: 2 of every 7 units, currentColor at 15%. */}
        <pattern
          id={hatchId}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="2" height="7" fill="currentColor" fillOpacity="0.15" />
        </pattern>
      </defs>

      {lanes.map((each) =>
        each.rain.length === 0 ? null : (
          <g key={`rain-${each.lane.from}-${each.lane.to}`}>
            <line
              x1={each.fromAt.x}
              y1={each.fromAt.y}
              x2={each.toAt.x}
              y2={each.toAt.y}
              strokeWidth="18"
              className="stroke-rain-band"
            />
            <line
              x1={each.fromAt.x}
              y1={each.fromAt.y}
              x2={each.toAt.x}
              y2={each.toAt.y}
              strokeWidth="18"
              stroke={`url(#${hatchId})`}
            />
          </g>
        ),
      )}

      {lanes.map((each) => (
        <line
          key={`lane-${each.lane.from}-${each.lane.to}`}
          x1={each.fromAt.x}
          y1={each.fromAt.y}
          x2={each.toAt.x}
          y2={each.toAt.y}
          strokeWidth="2"
          className={each.rain.length > 0 ? "stroke-rain-edge" : "stroke-muted"}
        />
      ))}

      {lanes.map((each) => {
        const at = midpoint(each.fromAt, each.toAt);
        return (
          <g key={`label-${each.lane.from}-${each.lane.to}`}>
            <rect
              x={at.x - 23}
              y={at.y - 11}
              width="46"
              height="22"
              rx="11"
              strokeWidth="1"
              className="fill-surface stroke-border"
            />
            <text
              x={at.x}
              y={at.y + 5}
              textAnchor="middle"
              fontSize="14"
              fontWeight="600"
              className="fill-fg tabular-nums"
            >
              {`${each.lane.corridor} · ${each.missions}`}
            </text>
          </g>
        );
      })}

      {lanes.flatMap((each) =>
        each.rain.map((window, index) => {
          const at = besideLane(each, 24 + index * 16);
          return (
            <text
              key={`rain-label-${each.lane.from}-${each.lane.to}-${window.start.toString()}`}
              x={at.x}
              y={at.y + 5}
              textAnchor="middle"
              fontSize="14"
              className="fill-fg tabular-nums"
            >
              {`Rain ${formatWindow(window)}`}
            </text>
          );
        }),
      )}

      {terminals.map((terminal) => {
        const at = TERMINAL_POSITIONS[terminal];
        return (
          <g key={terminal}>
            <circle cx={at.x} cy={at.y} r="7" strokeWidth="2" className="fill-surface stroke-fg" />
            <text
              x={at.x}
              y={labelY(terminal)}
              textAnchor="middle"
              fontSize="15"
              fontWeight="600"
              className="fill-fg"
            >
              {terminal}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
