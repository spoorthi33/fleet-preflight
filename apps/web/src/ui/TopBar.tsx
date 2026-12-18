import { CloudRain } from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useState } from "react";

import { formatNightLine } from "../board/format";
import type { LogoMotion } from "../opening";
import { LogoTruck } from "./LogoTruck";
import { useAnimationDone } from "./useAnimationDone";

interface TopBarProps {
  readonly span: { readonly start: Temporal.Instant; readonly end: Temporal.Instant };
  readonly now: Temporal.Instant;
  readonly rainOnCorridorA: boolean;
  readonly onRainChange: (on: boolean) => void;
  readonly themeControl: ReactNode;
  readonly logoMotion: LogoMotion;
}

/**
 * The truck next to the name. It drives in once (CSS "logo-drive", about 0.8 s) when `motion` turns
 * to "drive", and keeps its width while hidden so nothing shifts. The speed lines and bob run only
 * until it parks.
 */
function LogoSlot({ motion }: { motion: LogoMotion }) {
  const [parked, setParked] = useState(false);
  const slot = useRef<HTMLSpanElement>(null);
  useAnimationDone(slot, "logo-drive", () => setParked(true));
  return (
    <span className="logo-slot block w-11 shrink-0" data-motion={motion} ref={slot}>
      <LogoTruck moving={motion === "drive" && !parked} className="block w-11" />
    </span>
  );
}

/**
 * The app bar: one 52px row with the product, the night, the rain switch and the theme. Below 360px
 * the padding and gap shrink, so the row still fits at 320px.
 */
export function TopBar({
  span,
  now,
  rainOnCorridorA,
  onRainChange,
  themeControl,
  logoMotion,
}: TopBarProps) {
  return (
    <header className="flex h-13 items-center gap-2 border-b border-border bg-surface px-3 min-[360px]:gap-3 min-[360px]:px-4">
      <div className="flex items-center gap-2">
        <LogoSlot motion={logoMotion} />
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
          // The full name at every width. The visible word ("Rain" below 1024px) starts it, so voice
          // control finds it. Which corridor and when are on the timeline's rain strip and the map.
          aria-label="Rain forecast"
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
            Rain forecast
          </span>
          <span aria-hidden="true" className="lg:hidden">
            Rain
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
