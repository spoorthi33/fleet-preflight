import { CloudRain } from "lucide-react";
import type { ReactNode } from "react";

import { formatNightLine } from "../board/format";

interface TopBarProps {
  readonly span: { readonly start: Temporal.Instant; readonly end: Temporal.Instant };
  readonly now: Temporal.Instant;
  readonly rainOnCorridorA: boolean;
  readonly onRainChange: (on: boolean) => void;
  readonly themeControl: ReactNode;
}

/** The product mark: two terminals joined by a lane, on the accent color. Decorative. */
function Mark() {
  return (
    <svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 22 22">
      <rect width="22" height="22" rx="5" className="fill-accent" />
      <path
        d="M7 15L15 7"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-surface"
      />
      <circle cx="6.5" cy="15.5" r="2.5" className="fill-surface" />
      <circle cx="15.5" cy="6.5" r="2.5" className="fill-surface" />
    </svg>
  );
}

/** The app bar: one 52px row with the product, the night, the rain switch and the theme. */
export function TopBar({ span, now, rainOnCorridorA, onRainChange, themeControl }: TopBarProps) {
  return (
    <header className="flex h-13 items-center gap-3 border-b border-border bg-surface px-4">
      <div className="flex items-center gap-2">
        <Mark />
        <h1 className="text-[0.9375rem] font-semibold whitespace-nowrap">Fleet Preflight</h1>
      </div>
      <span aria-hidden="true" className="hidden h-5 w-px bg-border sm:block" />
      <p className="hidden truncate text-[0.8125rem] text-muted tabular-nums sm:block lg:hidden">
        {formatNightLine(span, now, { hours: false })}
      </p>
      <p className="hidden truncate text-[0.8125rem] text-muted tabular-nums lg:block">
        {formatNightLine(span, now, { hours: true })}
      </p>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={rainOnCorridorA}
          // The full name at every width. No "·", which screen readers can read out as "middle dot";
          // the visible words are still in it, in order, for voice control.
          aria-label="Rain on Corridor A"
          onClick={() => onRainChange(!rainOnCorridorA)}
          // On: filled, knob right. Off: outlined, knob left. The same font weight both ways, so the
          // pill keeps its width.
          className={`flex h-8 items-center gap-1.5 rounded-full border px-2 text-[0.8125rem] font-medium sm:px-3 ${
            rainOnCorridorA
              ? "border-accent bg-accent text-surface"
              : "border-muted bg-surface text-fg hover:bg-surface-2"
          }`}
        >
          <CloudRain aria-hidden="true" size={16} />
          <span aria-hidden="true" className="hidden lg:inline">
            Rain · Corridor A
          </span>
          <span aria-hidden="true" className="hidden sm:inline lg:hidden">
            Rain · A
          </span>
          <span
            aria-hidden="true"
            className={`relative h-4 w-7 shrink-0 rounded-full border ${
              rainOnCorridorA ? "border-surface bg-surface" : "border-muted bg-surface-2"
            }`}
          >
            <span
              className={`absolute top-0.5 size-2.5 rounded-full motion-safe:transition-[left] ${
                rainOnCorridorA ? "left-3.5 bg-accent" : "left-0.5 bg-muted"
              }`}
            />
          </span>
        </button>
        {themeControl}
      </div>
    </header>
  );
}
