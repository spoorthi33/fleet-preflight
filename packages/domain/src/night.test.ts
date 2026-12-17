import { describe, expect, it } from "vitest";

import { corridorOf } from "./night";
import { at, codes, mission, night, rain, truck, verdictOf } from "./night.fixture";

describe("lanes", () => {
  it("a lane is found in both directions", () => {
    const tonight = night();
    expect(corridorOf(tonight, "Northgate", "Harbor")).toBe("A");
    expect(corridorOf(tonight, "Harbor", "Northgate")).toBe("A");
  });

  it("a missing lane has no corridor", () => {
    expect(corridorOf(night(), "Mesa", "Cedar Point")).toBeUndefined();
  });

  it("a mission on the reverse lane gets that corridor's weather", () => {
    const tonight = night({
      trucks: [truck("T1")],
      missions: [mission("M1", "T1", "21:30", "23:00", { from: "Harbor", to: "Northgate" })],
      rain: [rain("A", "21:00", "03:00")],
      now: at("18:00"),
    });
    expect(codes(verdictOf(tonight, "M1").blocking)).toEqual(["rain-not-cleared"]);
  });
});
