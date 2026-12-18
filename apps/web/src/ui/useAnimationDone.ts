import type { RefObject } from "react";
import { useEffect, useEffectEvent } from "react";

/**
 * Calls `onDone` when the element's own CSS animation `name` ends or is cancelled. React has no
 * animationcancel prop, so both are native listeners. Both events bubble, so animations of child
 * elements, and other animations on this one, are ignored.
 */
export function useAnimationDone(
  ref: RefObject<HTMLElement | null>,
  name: string,
  onDone: () => void,
): void {
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const element = ref.current;
    if (element === null) {
      return () => {};
    }
    const listener = (event: AnimationEvent) => {
      if (event.target === element && event.animationName === name) {
        done();
      }
    };
    element.addEventListener("animationend", listener);
    element.addEventListener("animationcancel", listener);
    return () => {
      element.removeEventListener("animationend", listener);
      element.removeEventListener("animationcancel", listener);
    };
  }, [ref, name]);
}
