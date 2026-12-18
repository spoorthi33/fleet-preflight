import { expect, it, vi } from "vitest";

import { roadShape } from "./road-shapes";

// The committed file has each road one way only. Here one road is fetched both ways, listed in the
// order that would let a reversed copy overwrite the other direction's own road.
vi.mock("./road-shapes.json", () => ({
  default: {
    "Cleveland|Erie": [
      [1, 1],
      [2, 2],
    ],
    "Erie|Cleveland": [
      [3, 3],
      [4, 4],
    ],
  },
}));

it("keeps each direction's own road when a road was fetched both ways", () => {
  expect(roadShape({ from: "Cleveland", to: "Erie" })).toEqual([
    { lng: 1, lat: 1 },
    { lng: 2, lat: 2 },
  ]);
  expect(roadShape({ from: "Erie", to: "Cleveland" })).toEqual([
    { lng: 3, lat: 3 },
    { lng: 4, lat: 4 },
  ]);
});
