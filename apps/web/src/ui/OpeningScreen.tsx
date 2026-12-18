import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { LayerEvent } from "../opening";
import { LAYER_START, nextLayer, PRESS_WAIT_MS } from "../opening";
import { LogoTruck } from "./LogoTruck";
import { useAnimationDone } from "./useAnimationDone";

/** If the animations never run or never end, the layer is due to go after this long. */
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
 * Any click or key skips it. CSS runs the motion (index.css, "Opening screen"); `nextLayer` in
 * opening.ts decides when the layer may leave.
 */
export function OpeningScreen({ onFadeStart, onDone }: OpeningScreenProps) {
  const [fading, setFading] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const truck = useRef<HTMLDivElement>(null);

  // Read the latest onDone without restarting the timers when the parent renders again.
  const done = useEffectEvent(() => onDone());

  useEffect(() => {
    const element = layer.current;
    let state = LAYER_START;
    let pressWait: number | undefined;
    const send = (event: LayerEvent) => {
      const next = nextLayer(state, event);
      state = next.state;
      if (next.remove) {
        done();
      } else if (state.due && pressWait === undefined) {
        // Due while a press is held: wait for its click, but not for long.
        pressWait = window.setTimeout(() => send("press-timeout"), PRESS_WAIT_MS);
      }
    };

    // Click, not pointerdown, skips: the layer stays until the whole tap has landed on it. A press
    // that started on the layer also holds off the fade end and the fallback (nextLayer). Keys
    // aren't prevented, so the first press still works.
    const down = () => send("pointerdown");
    const click = () => send("click");
    const key = () => send("keydown");
    const cancel = () => send("pointercancel");
    // The layer's own fade, ended or cancelled. Both events bubble from its children.
    const faded = (event: AnimationEvent) => {
      if (event.target === element && event.animationName === "opening-fade") {
        send("due");
      }
    };
    element?.addEventListener("pointerdown", down);
    element?.addEventListener("animationend", faded);
    element?.addEventListener("animationcancel", faded);
    window.addEventListener("click", click, { capture: true });
    window.addEventListener("keydown", key, { capture: true });
    window.addEventListener("pointercancel", cancel, { capture: true });
    const fallback = window.setTimeout(() => send("due"), FALLBACK_MS);
    return () => {
      element?.removeEventListener("pointerdown", down);
      element?.removeEventListener("animationend", faded);
      element?.removeEventListener("animationcancel", faded);
      window.removeEventListener("click", click, { capture: true });
      window.removeEventListener("keydown", key, { capture: true });
      window.removeEventListener("pointercancel", cancel, { capture: true });
      window.clearTimeout(fallback);
      window.clearTimeout(pressWait);
    };
  }, []);

  // Ended or cancelled both count, so the layer never stays over the board.
  useAnimationDone(truck, "opening-drive", () => {
    if (!fading) {
      setFading(true);
      onFadeStart();
    }
  });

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
          <p className="text-sm text-muted sm:text-base">Thursday night · rain on corridor A</p>
        </div>
      </div>
    </div>
  );
}
