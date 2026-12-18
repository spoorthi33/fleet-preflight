// Whether the Network view shows the real map, or the simple drawn map as a fallback. A plain
// reducer, so every path into the fallback is tested without a browser.

export type MapLoad = "loading" | "ready" | "fallback";

export interface MapLoadState {
  readonly load: MapLoad;
  /** Counts the styles started: the first, then one per theme switch. Each gets its own timer. */
  readonly attempt: number;
}

export const INITIAL_MAP_LOAD: MapLoadState = { load: "loading", attempt: 0 };

export type MapLoadEvent =
  /** The browser has no WebGL2, which MapLibre 6 needs. */
  | { readonly type: "no-webgl" }
  /** `new Map(...)` threw, or the map's chunk failed to load or render. */
  | { readonly type: "create-threw" }
  /** The style itself (not a tile or a source) failed to load. */
  | { readonly type: "style-error" }
  /** The style started as `attempt` hadn't loaded within MAP_LOAD_TIMEOUT_MS. */
  | { readonly type: "timeout"; readonly attempt: number }
  /** The style loaded. */
  | { readonly type: "loaded" }
  /** The theme changed, and a new style is loading. */
  | { readonly type: "restyle" };

/** How long the style may take to load before the simple map shows instead. */
export const MAP_LOAD_TIMEOUT_MS = 8000;

/**
 * The next state. The fallback is final: once the simple map shows, it stays. A late `loaded` (after
 * a timeout) doesn't bring the real map back, so the view never flips twice. A timeout counts only
 * for the style that is loading now, not one replaced by a later theme switch.
 */
export function nextMapLoad(state: MapLoadState, event: MapLoadEvent): MapLoadState {
  if (state.load === "fallback") {
    return state;
  }
  const fallback: MapLoadState = { ...state, load: "fallback" };
  switch (event.type) {
    case "no-webgl":
    case "create-threw":
      return fallback;
    case "style-error":
      // Only while a style is loading; once it has, a stray error leaves the map as it is.
      return state.load === "loading" ? fallback : state;
    case "timeout":
      return state.load === "loading" && event.attempt === state.attempt ? fallback : state;
    case "loaded":
      return { ...state, load: "ready" };
    case "restyle":
      return { load: "loading", attempt: state.attempt + 1 };
    default:
      return state;
  }
}

/** The fields of a MapLibre `error` event that tell a style failure from a tile or source failure. */
export interface MapErrorEvent {
  readonly error?: unknown;
  readonly sourceId?: unknown;
  readonly source?: unknown;
  readonly tile?: unknown;
}

/**
 * Whether a MapLibre `error` event is the style failing to load: not about a tile or a source, and
 * while the style isn't loaded. Tile and source errors never cause the fallback.
 */
export function isStyleLoadError(event: MapErrorEvent, styleLoaded: boolean): boolean {
  const aboutSource =
    event.sourceId !== undefined || event.source !== undefined || event.tile !== undefined;
  return !aboutSource && !styleLoaded;
}
