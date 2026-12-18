// Changes to the base map's own style. Type-only imports from the style spec, so this runs in Node
// tests and adds nothing to any bundle but the map's.

import type {
  ExpressionFilterSpecification,
  FilterSpecification,
  LayerSpecification,
  LegacyFilterSpecification,
} from "@maplibre/maplibre-gl-style-spec";

import type { Theme } from "../theme";

/** OpenFreeMap's base styles, one per theme. The browser tests stub these same URLs. */
export const MAP_STYLES: Readonly<Record<Theme, string>> = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

/** A layer's new filter. */
export interface FilterChange {
  readonly id: string;
  readonly filter: FilterSpecification;
}

/**
 * Whether a filter uses expression syntax, as opposed to the legacy filter syntax. The same test as
 * the style spec's `isExpressionFilter`, which maplibre-gl doesn't export. The two syntaxes can't be
 * mixed inside one `all`.
 */
export function isExpressionFilter(filter: unknown): filter is ExpressionFilterSpecification {
  if (filter === true || filter === false) {
    return true;
  }
  if (!Array.isArray(filter) || filter.length === 0) {
    return false;
  }
  const [operator, first, second] = filter as unknown[];
  switch (operator) {
    case "has":
      return filter.length >= 2 && first !== "$id" && first !== "$type";
    case "in":
      return filter.length >= 3 && (typeof first !== "string" || Array.isArray(second));
    case "!in":
    case "!has":
    case "none":
      return false;
    case "==":
    case "!=":
    case ">":
    case ">=":
    case "<":
    case "<=":
      return filter.length !== 3 || Array.isArray(first) || Array.isArray(second);
    case "any":
    case "all":
      return filter
        .slice(1)
        .every((each: unknown) => typeof each === "boolean" || isExpressionFilter(each));
    default:
      return true;
  }
}

const NAME_FIELDS = ["name", "name_en"] as const;

function hidingFilter(
  existing: FilterSpecification | undefined,
  names: readonly string[],
): FilterSpecification {
  // The labels read `name_en`, else `name`. Both syntaxes hide a place if either field is one of our
  // towns, so they behave the same.
  if (existing !== undefined && !isExpressionFilter(existing)) {
    const legacy: LegacyFilterSpecification = existing;
    return ["all", legacy, ["!in", "name", ...names], ["!in", "name_en", ...names]];
  }
  const hide: ExpressionFilterSpecification = [
    "all",
    ...NAME_FIELDS.map((field): ExpressionFilterSpecification => [
      "!",
      ["in", ["coalesce", ["get", field], ""], ["literal", names]],
    ]),
  ];
  return existing === undefined ? hide : ["all", existing, hide];
}

/**
 * New filters for the base map's place labels, so our terminals' towns aren't named twice: every
 * symbol layer on the `place` source layer keeps its own filter and also drops those names. Handles
 * legacy filters, expression filters and no filter.
 */
export function hideTownLabels(
  layers: readonly LayerSpecification[],
  names: readonly string[],
): readonly FilterChange[] {
  return layers.flatMap((layer): FilterChange[] =>
    layer.type === "symbol" && layer["source-layer"] === "place"
      ? [{ id: layer.id, filter: hidingFilter(layer.filter, names) }]
      : [],
  );
}
