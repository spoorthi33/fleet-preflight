import type { RefObject } from "react";
import { useEffect, useState } from "react";

/**
 * True while the element's content is wider than the element, so it scrolls sideways. Follows
 * resizes of the element and of its first child (the table inside a scroll box).
 */
export function useScrollsSideways(ref: RefObject<HTMLElement | null>): boolean {
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (element === null) {
      return () => {};
    }
    const measure = () => setScrolls(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.firstElementChild !== null) {
      observer.observe(element.firstElementChild);
    }
    return () => observer.disconnect();
  }, [ref]);
  return scrolls;
}
