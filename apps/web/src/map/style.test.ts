import type { FilterSpecification, LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";

import { hideTownLabels, isExpressionFilter } from "./style";

const TOWNS = ["Cleveland", "Erie"];
const EXPRESSION_HIDE = [
  "all",
  ["!", ["in", ["coalesce", ["get", "name"], ""], ["literal", TOWNS]]],
  ["!", ["in", ["coalesce", ["get", "name_en"], ""], ["literal", TOWNS]]],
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

/** Whether a place feature with these names still shows under the layer's new filter. */
function shows(filter: FilterSpecification | undefined, properties: Record<string, string>) {
  const compiled = featureFilter(filter, "filter");
  return compiled.filter({ zoom: 8 }, { type: 1, properties: { class: "city", ...properties } });
}

describe("hideTownLabels, as MapLibre evaluates it", () => {
  const places = [
    { name: "Cleveland" },
    { name: "Cleveland", name_en: "Cleveland" },
    { name: "Erie", name_en: "Erie" },
    // A local name with our town as its English name, and the other way round.
    { name: "Kleveland", name_en: "Cleveland" },
    { name: "Erie", name_en: "Lake Erie Town" },
    { name: "Akron" },
    { name: "Akron", name_en: "Akron" },
    {},
  ];

  it("hides the same places with a legacy filter, an expression filter and no filter", () => {
    const [legacy] = hideTownLabels([symbol("a", ["==", "class", "city"])], TOWNS);
    const [expression] = hideTownLabels([symbol("b", ["==", ["get", "class"], "city"])], TOWNS);
    const [bare] = hideTownLabels([symbol("c")], TOWNS);
    const results = [legacy, expression, bare].map((change) =>
      places.map((place) => shows(change?.filter, place)),
    );
    expect(results[0]).toEqual([false, false, false, false, false, true, true, true]);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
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
