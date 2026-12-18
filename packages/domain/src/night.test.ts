import { describe, expect, it } from "vitest";

import { corridorOf } from "./night";
import { at, codes, mission, night, rain, truck, verdictOf } from "./night.fixture";

describe("lanes", () => {
  it("a lane is found in both directions", () => {
    const tonight = night();
    expect(corridorOf(tonight, "Cleveland", "Erie")).toBe("A");
    expect(corridorOf(tonight, "Erie", "Cleveland")).toBe("A");
  });

  it("a missing lane has no corridor", () => {
    expect(corridorOf(night(), "Youngstown", "Pittsburgh")).toBeUndefined();
  });

  it("a mission on the reverse lane gets that corridor's weather", () => {
    const tonight = night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "21:30", "23:00", { from: "Erie", to: "Cleveland" })],
      rain: [rain("A", "21:00", "03:00")],
      now: at("18:00"),
    });
    expect(codes(verdictOf(tonight, "M1").blocking)).toEqual(["rain-not-cleared"]);
  });
});
