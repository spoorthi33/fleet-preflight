import type { TimeWindow } from "@fleet-preflight/domain";

import type { MissionView, TruckRow } from "../board/board-state";
import { describeReassignment, statusLabel } from "../board/describe";
import { formatTime, formatWindow } from "../board/format";
import { placeOnTrack, wholeHours, xPercent } from "../board/timeline-scale";
import { STATUS_CLASSES, StatusShape } from "./status";

/** Width of the truck column; the track takes the rest. */
const HEADER = "7rem";

interface TimelineProps {
  readonly rows: readonly TruckRow[];
  readonly span: TimeWindow;
  readonly now: Temporal.Instant;
  readonly selectedMissionId: string | undefined;
  readonly onSelect: (missionId: string) => void;
}

/** A point on the track, as a CSS length from the left edge of the whole row. */
function onRow(percent: number): string {
  return `calc(${HEADER} + (100% - ${HEADER}) * ${percent / 100})`;
}

function barLabel({ mission, verdict, reassignment }: MissionView): string {
  // Starts with the visible text, "M-112 Blocked", so speech input can name it (WCAG 2.5.3).
  const parts = [
    `${mission.id} ${statusLabel(verdict.status)}`,
    `${mission.from} to ${mission.to}`,
    formatWindow(mission),
  ];
  if (reassignment !== undefined) {
    parts.push(describeReassignment(reassignment, mission));
  }
  return parts.join(", ");
}

function MissionBar({
  view,
  span,
  selected,
  onSelect,
}: {
  view: MissionView;
  span: TimeWindow;
  selected: boolean;
  onSelect: (missionId: string) => void;
}) {
  const { mission, verdict } = view;
  const place = placeOnTrack(mission, span);
  const classes = STATUS_CLASSES[verdict.status];
  const label = barLabel(view);
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={() => onSelect(mission.id)}
      style={{ left: `${place.left}%`, width: `${place.width}%` }}
      className={`absolute top-4 bottom-1.5 z-10 flex min-w-6 flex-col justify-center overflow-hidden rounded border px-2 text-left text-xs leading-tight ${classes.fill} ${classes.line} ${classes.text} ${
        selected ? "border-2 ring-2 ring-fg ring-offset-1 ring-offset-bg" : ""
      }`}
    >
      <span className="flex items-center gap-1.5 truncate font-semibold">
        <StatusShape status={verdict.status} />
        {mission.id}
        <span className="font-normal">{statusLabel(verdict.status)}</span>
      </span>
      <span className="truncate">
        {mission.from} → {mission.to}
      </span>
    </button>
  );
}

/** Missions as bars on one row per truck, 18:00 to 06:00 across. */
export function Timeline({ rows, span, now, selectedMissionId, onSelect }: TimelineProps) {
  const hours = wholeHours(span);
  return (
    <section aria-labelledby="timeline-heading" className="rounded border border-border bg-surface">
      <h2 id="timeline-heading" className="sr-only">
        Timeline by truck
      </h2>
      <div className="overflow-x-auto">
        <div className="relative min-w-[56rem] pb-6">
          <div
            aria-hidden="true"
            className="relative h-7 border-b border-border text-xs text-muted"
          >
            {hours.map((hour, index) => (
              <span
                key={hour.toString()}
                // The last label ends at the edge instead of running past it.
                className={`absolute top-1.5 ${index === hours.length - 1 ? "-translate-x-full pr-1" : "-translate-x-1/2"}`}
                style={{ left: onRow(xPercent(hour, span)) }}
              >
                {formatTime(hour)}
              </span>
            ))}
          </div>

          <ol>
            {rows.map((row) => (
              <li
                key={row.truck.id}
                className="grid border-b border-border last:border-b-0"
                style={{ gridTemplateColumns: `${HEADER} 1fr` }}
              >
                <div className="flex flex-col justify-center gap-0.5 border-r border-border px-3 py-1">
                  <span className="text-sm font-semibold">{row.truck.id}</span>
                  {row.truck.rainCleared && (
                    <span className="w-fit rounded border border-border px-1 text-[0.6875rem] text-muted">
                      Rain-cleared
                    </span>
                  )}
                </div>
                <div className="relative h-16">
                  {hours.map((hour) => (
                    <span
                      key={hour.toString()}
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-grid"
                      style={{ left: `${xPercent(hour, span)}%` }}
                    />
                  ))}
                  {row.rain.map((rain) => {
                    const place = placeOnTrack(rain, span);
                    return (
                      <span
                        key={`${rain.corridor}-${rain.start.toString()}`}
                        className="absolute top-0 bottom-0 border-x border-dashed border-rain-edge bg-rain-band"
                        style={{ left: `${place.left}%`, width: `${place.width}%` }}
                      >
                        <span className="absolute top-0 left-1 text-[0.6875rem] whitespace-nowrap text-muted">
                          Rain · Corridor {rain.corridor}
                        </span>
                      </span>
                    );
                  })}
                  {row.missions.map((view) => (
                    <MissionBar
                      key={view.mission.id}
                      view={view}
                      span={span}
                      selected={view.mission.id === selectedMissionId}
                      onSelect={onSelect}
                    />
                  ))}
                </div>
              </li>
            ))}
          </ol>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-accent"
            style={{ left: onRow(xPercent(now, span)) }}
          >
            <span className="absolute bottom-1 left-1 rounded bg-accent px-1 text-[0.6875rem] font-semibold whitespace-nowrap text-surface">
              Now {formatTime(now)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
