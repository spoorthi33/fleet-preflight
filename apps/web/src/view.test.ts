import { describe, expect, it } from "vitest";

import { effectiveView, viewsFor } from "./view";

describe("effectiveView", () => {
  it("shows the chosen view on a wide screen", () => {
    expect(effectiveView("timeline", true)).toBe("timeline");
    expect(effectiveView("list", true)).toBe("list");
    expect(effectiveView("network", true)).toBe("network");
  });

  it("falls back from the timeline to the list on a narrow screen", () => {
    expect(effectiveView("timeline", false)).toBe("list");
    expect(effectiveView("list", false)).toBe("list");
    expect(effectiveView("network", false)).toBe("network");
  });
});

describe("viewsFor", () => {
  it("offers all three views on a wide screen and no timeline on a narrow one", () => {
    expect(viewsFor(true).map((each) => each.label)).toEqual(["Timeline", "List", "Network"]);
    expect(viewsFor(false).map((each) => each.label)).toEqual(["List", "Network"]);
  });
});
