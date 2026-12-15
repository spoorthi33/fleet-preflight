import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { totalMinutes } from "./index";

describe("totalMinutes", () => {
  it("is zero for an empty list", () => {
    expect(totalMinutes([])).toBe(0);
  });

  it("does not depend on order", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 10_000 })), (minutes) => {
        const reversed = minutes.toReversed();
        expect(totalMinutes(reversed)).toBe(totalMinutes(minutes));
      }),
    );
  });
});
