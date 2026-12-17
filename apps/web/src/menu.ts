// Keyboard movement in a menu (WAI-ARIA menu pattern): arrows wrap, Home and End jump.

/** The item to focus after `key`, or undefined when the key doesn't move focus. */
export function menuIndexAfterKey(key: string, index: number, count: number): number | undefined {
  switch (key) {
    case "ArrowDown":
      return (index + 1) % count;
    case "ArrowUp":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return undefined;
  }
}
