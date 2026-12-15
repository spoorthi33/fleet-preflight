import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { truckIds } from "./index";

describe("truckIds", () => {
  it("starts at T-001", () => {
    expect(truckIds(2)).toEqual(["T-001", "T-002"]);
  });

  it("returns the requested number of unique ids", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 999 }), (count) => {
        const ids = truckIds(count);
        expect(ids).toHaveLength(count);
        expect(new Set(ids).size).toBe(count);
      }),
    );
  });
});
