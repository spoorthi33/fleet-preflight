import { describe, expect, it } from "vitest";

import { menuIndexAfterKey } from "./menu";

describe("menuIndexAfterKey", () => {
  it("moves down and up, wrapping at both ends", () => {
    expect(menuIndexAfterKey("ArrowDown", 0, 3)).toBe(1);
    expect(menuIndexAfterKey("ArrowDown", 2, 3)).toBe(0);
    expect(menuIndexAfterKey("ArrowUp", 1, 3)).toBe(0);
    expect(menuIndexAfterKey("ArrowUp", 0, 3)).toBe(2);
  });

  it("jumps to the first and last item", () => {
    expect(menuIndexAfterKey("Home", 2, 3)).toBe(0);
    expect(menuIndexAfterKey("End", 0, 3)).toBe(2);
  });

  it("leaves other keys to the caller", () => {
    expect(menuIndexAfterKey("Enter", 1, 3)).toBeUndefined();
    expect(menuIndexAfterKey("a", 1, 3)).toBeUndefined();
  });
});
