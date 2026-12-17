import type { Status } from "@fleet-preflight/domain";

import { STATUSES } from "../board/board-state";
import { statusLabel, summarySentence } from "../board/describe";
import { formatNight, formatTime } from "../board/format";
import { StatusShape } from "./status";
import type { ReactNode } from "react";

interface TopBarProps {
  readonly span: { readonly start: Temporal.Instant; readonly end: Temporal.Instant };
  readonly now: Temporal.Instant;
  readonly counts: Readonly<Record<Status, number>>;
  readonly refusedCount: number;
  readonly rainOnCorridorA: boolean;
  readonly onRainChange: (on: boolean) => void;
  readonly themeControl: ReactNode;
}

export function TopBar({
  span,
  now,
  counts,
  refusedCount,
  rainOnCorridorA,
  onRainChange,
  themeControl,
}: TopBarProps) {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border bg-surface px-4 py-3">
      <div>
        <h1 className="text-base font-semibold">Fleet Preflight</h1>
        <p className="text-sm text-muted tabular-nums">
          {formatNight(span)} · now {formatTime(now)}
        </p>
      </div>

      <ul aria-label="Missions by status" className="flex flex-wrap items-center gap-4 text-sm">
        {STATUSES.map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <StatusShape status={status} />
            <span className="font-semibold tabular-nums">{counts[status]}</span>
            <span className="text-muted">{statusLabel(status)}</span>
          </li>
        ))}
      </ul>
      {/* Implicitly role="status"; aria-live is spelled out for screen readers that miss it. */}
      <output aria-live="polite" className="sr-only">
        {summarySentence(counts, refusedCount)}
      </output>

      <div className="ml-auto flex flex-wrap items-center gap-4">
        <button
          type="button"
          role="switch"
          aria-checked={rainOnCorridorA}
          onClick={() => onRainChange(!rainOnCorridorA)}
          className="flex min-h-8 items-center gap-2 rounded px-2 text-sm"
        >
          <span
            aria-hidden="true"
            className={`relative inline-block h-5 w-9 rounded-full border motion-safe:transition-colors ${
              rainOnCorridorA ? "border-accent bg-accent" : "border-muted bg-surface-2"
            }`}
          >
            <span
              className={`absolute top-0.5 size-3.5 rounded-full motion-safe:transition-all ${
                rainOnCorridorA ? "left-[18px] bg-surface" : "left-0.5 bg-muted"
              }`}
            />
          </span>
          Rain on Corridor A
        </button>
        {themeControl}
      </div>
    </header>
  );
}
