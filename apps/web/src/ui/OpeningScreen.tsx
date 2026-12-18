import { useEffect, useEffectEvent, useRef, useState } from "react";

import { LogoTruck } from "./LogoTruck";
import { useAnimationDone } from "./useAnimationDone";

/** If the animations never run or never end, the layer still goes after this long. */
const FALLBACK_MS = 2500;

interface OpeningScreenProps {
  /** The truck has left and the layer starts to fade: the logo truck can drive in. */
  readonly onFadeStart: () => void;
  /** The layer is done (faded, skipped or timed out): unmount it and start the logo if not yet. */
  readonly onDone: () => void;
}

/**
 * The first-load screen: a truck drives through the rain in about 1.5 s, then the layer fades to the
 * board, which is rendered underneath from the start. Hidden from screen readers and never focused.
 * Any click or key skips it. CSS runs the motion (index.css, "Opening screen").
 */
export function OpeningScreen({ onFadeStart, onDone }: OpeningScreenProps) {
  const [fading, setFading] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const truck = useRef<HTMLDivElement>(null);

  // Read the latest onDone without restarting the timer when the parent renders again.
  const done = useEffectEvent(() => onDone());

  useEffect(() => {
    // Click, not pointerdown: the layer stays until the whole tap has landed on it, so no part of
    // it reaches the board underneath. Keys aren't prevented, so the first press still works.
    const skip = () => done();
    window.addEventListener("click", skip, { capture: true });
    window.addEventListener("keydown", skip, { capture: true });
    const fallback = window.setTimeout(() => done(), FALLBACK_MS);
    return () => {
      window.removeEventListener("click", skip, { capture: true });
      window.removeEventListener("keydown", skip, { capture: true });
      window.clearTimeout(fallback);
    };
  }, []);

  // Ended or cancelled both count, so the layer never stays over the board.
  useAnimationDone(truck, "opening-drive", () => {
    if (!fading) {
      setFading(true);
      onFadeStart();
    }
  });
  useAnimationDone(layer, "opening-fade", onDone);

  return (
    <div
      ref={layer}
      aria-hidden="true"
      className="opening fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-bg"
      data-fading={fading ? "" : undefined}
    >
      <div className="opening-rain absolute" />
      <div className="relative flex w-full flex-col items-center">
        <div ref={truck} className="opening-truck relative z-10">
          <LogoTruck moving className="block w-[190px] sm:w-[260px]" />
        </div>
        {/* Pulled up under the wheels: the drawing has about 7% empty space below them. */}
        <div className="opening-road -mt-3.5 h-0.5 w-full sm:-mt-5" />
        <div className="opening-text mt-6 flex flex-col items-center gap-1 text-center">
          <p className="text-xl font-semibold text-fg sm:text-2xl">Fleet Preflight</p>
          <p className="text-sm text-muted sm:text-base">Thursday night · rain on route A</p>
        </div>
      </div>
    </div>
  );
}
