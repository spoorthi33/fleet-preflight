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
          className={`flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-full border px-2 text-[0.8125rem] sm:px-3 ${
            rainOnCorridorA
              ? "border-accent bg-accent font-medium text-surface"
              : "border-border text-fg hover:bg-surface-2"
          }`}
        >
          <CloudRain aria-hidden="true" size={16} />
          <span aria-hidden="true" className="hidden lg:inline">
            Rain · Corridor A
          </span>
          <span aria-hidden="true" className="hidden sm:inline lg:hidden">
            Rain · A
          </span>
        </button>
        {themeControl}
      </div>
    </header>
  );
}
