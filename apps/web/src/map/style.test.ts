import type { FilterSpecification, LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";

import { hideTownLabels, isExpressionFilter } from "./style";

const TOWNS = ["Cleveland", "Erie"];
const EXPRESSION_HIDE = [
  "!",
  ["in", ["coalesce", ["get", "name_en"], ["get", "name"]], ["literal", TOWNS]],
];

function symbol(id: string, filter?: FilterSpecification): LayerSpecification {
  return {
    id,
    type: "symbol",
    source: "openmaptiles",
    "source-layer": "place",
    ...(filter === undefined ? {} : { filter }),
  };
}

describe("hideTownLabels", () => {
  it("adds a legacy !in to a legacy filter, keeping the whole filter legacy", () => {
    const legacy: FilterSpecification = ["all", ["==", "class", "city"], ["<=", "rank", 3]];
    const [change] = hideTownLabels([symbol("label_city", legacy)], TOWNS);
    expect(change).toEqual({
      id: "label_city",
      filter: [
        "all",
        legacy,
        ["!in", "name", "Cleveland", "Erie"],
        ["!in", "name_en", "Cleveland", "Erie"],
      ],
    });
    expect(isExpressionFilter(change?.filter)).toBe(false);
  });

  it("adds an expression to an expression filter, as OpenFreeMap's styles use today", () => {
    const expression: FilterSpecification = ["==", ["get", "class"], "town"];
    const [change] = hideTownLabels([symbol("label_town", expression)], TOWNS);
    expect(change).toEqual({ id: "label_town", filter: ["all", expression, EXPRESSION_HIDE] });
    expect(isExpressionFilter(change?.filter)).toBe(true);
  });

  it("uses the expression alone when the layer has no filter", () => {
    expect(hideTownLabels([symbol("label_other")], TOWNS)).toEqual([
      { id: "label_other", filter: EXPRESSION_HIDE },
    ]);
  });

  it("leaves other layers alone: roads, water names, place layers that aren't symbols", () => {
    const layers: LayerSpecification[] = [
      { id: "bg", type: "background" },
      {
        id: "road_label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
      },
      { id: "water_name", type: "symbol", source: "openmaptiles", "source-layer": "water_name" },
      { id: "place_dot", type: "circle", source: "openmaptiles", "source-layer": "place" },
    ];
    expect(hideTownLabels(layers, TOWNS)).toEqual([]);
  });
});

describe("isExpressionFilter", () => {
  it("tells the two syntaxes apart", () => {
    expect(isExpressionFilter(["==", "class", "city"])).toBe(false);
    expect(isExpressionFilter(["has", "$type"])).toBe(false);
    expect(isExpressionFilter(["in", "class", "city", "town"])).toBe(false);
    expect(isExpressionFilter(["!in", "class", "city"])).toBe(false);
    expect(isExpressionFilter(["all", ["==", "class", "city"], ["!has", "capital"]])).toBe(false);

    expect(isExpressionFilter(["==", ["get", "class"], "city"])).toBe(true);
    expect(isExpressionFilter(["in", ["get", "class"], ["literal", ["city"]]])).toBe(true);
    expect(isExpressionFilter(["match", ["get", "class"], ["city"], true, false])).toBe(true);
    expect(isExpressionFilter(["all", ["==", ["get", "class"], "city"], true])).toBe(true);
    expect(isExpressionFilter(true)).toBe(true);
  });
});
