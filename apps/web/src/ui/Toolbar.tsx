import type { Status } from "@fleet-preflight/domain";
import type { Ref } from "react";

import { STATUSES } from "../board/board-state";
import { statusLabel, summarySentence } from "../board/describe";
import type { View } from "../view";
import { viewsFor } from "../view";
import { StatusShape } from "./status";

interface ToolbarProps {
  readonly viewSwitchRef: Ref<HTMLFieldSetElement>;
  readonly wide: boolean;
  /** The view on screen, after the narrow-screen fallback. */
  readonly shown: View;
  readonly onViewChange: (view: View) => void;
  readonly counts: Readonly<Record<Status, number>>;
  readonly refusedCount: number;
  readonly hasRain: boolean;
}

/** Under the app bar: the view switch, then the status summary and the rain legend. */
export function Toolbar({
  viewSwitchRef,
  wide,
  shown,
  onViewChange,
  counts,
  refusedCount,
  hasRain,
}: ToolbarProps) {
  return (
    // A named section is a region landmark, so the view switch and the counts aren't left outside
    // every landmark.
    <section
      aria-label="View and status"
      className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2"
    >
      <fieldset ref={viewSwitchRef} className="flex rounded border border-border bg-surface p-0.5">
        <legend className="sr-only">View</legend>
        {viewsFor(wide).map((each) => (
          <button
            key={each.view}
            type="button"
            aria-pressed={shown === each.view}
            onClick={() => onViewChange(each.view)}
            className={`min-h-7 rounded px-3 text-sm ${
              shown === each.view ? "bg-accent font-medium text-surface" : "text-fg"
            }`}
          >
            {each.label}
          </button>
        ))}
      </fieldset>

      <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-2">
        <ul aria-label="Missions by status" className="flex flex-wrap items-center gap-1.5">
          {STATUSES.map((status) => (
            <li
              key={status}
              className="flex h-6 items-center gap-1 rounded-full bg-surface-2 px-2 text-xs"
            >
              <StatusShape status={status} size={10} />
              <span className="font-semibold tabular-nums">{counts[status]}</span>
              <span className="sr-only text-muted lg:not-sr-only">{statusLabel(status)}</span>
            </li>
          ))}
        </ul>
        {hasRain && (
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <span
              aria-hidden="true"
              className="inline-block size-3 rounded-sm border border-rain-edge text-fg rain-hatch"
            />
            In rain
          </p>
        )}
      </div>
      {/* Implicitly role="status"; aria-live is spelled out for screen readers that miss it. */}
      <output aria-live="polite" className="sr-only">
        {summarySentence(counts, refusedCount)}
      </output>
    </section>
  );
}
