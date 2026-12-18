// Whether the Network view shows the real map, or the simple drawn map as a fallback. A plain
// reducer, so every path into the fallback is tested without a browser.

/**
 * - downloading: the map's chunk (MapLibre, its worker, the road shapes) is on its way.
 * - loading: the map exists and a style is loading.
 * - ready: the style has loaded.
 * - fallback: the simple map shows, for good.
 */
export type MapLoad = "downloading" | "loading" | "ready" | "fallback";

export interface MapLoadState {
  readonly load: MapLoad;
  /**
   * Counts the waits started: the download, then each style (the first, and one per theme switch).
   * Each wait has its own timer, and a timeout counts only for the wait that is still running.
   */
  readonly attempt: number;
}

export const INITIAL_MAP_LOAD: MapLoadState = { load: "downloading", attempt: 0 };

export type MapLoadEvent =
  /** The browser has no WebGL2, which MapLibre 6 needs. */
  | { readonly type: "no-webgl" }
  /** `new Map(...)` threw, or the map's chunk failed to load or render. */
  | { readonly type: "create-threw" }
  /** The chunk arrived and the map was created; its first style starts loading now. */
  | { readonly type: "created" }
  /** The style request itself failed (see isStyleLoadError). */
  | { readonly type: "style-error" }
  /** The wait started as `attempt` ran past its limit. */
  | { readonly type: "timeout"; readonly attempt: number }
  /** The style loaded. */
  | { readonly type: "loaded" }
  /** The theme changed, and a new style is loading. */
  | { readonly type: "restyle" };

/** How long a style may take to load, from when it is requested, before the simple map shows. */
export const MAP_LOAD_TIMEOUT_MS = 8000;
/** How long the map's chunk may take to download before the simple map shows. */
export const CHUNK_TIMEOUT_MS = 20_000;

/** The limit on the wait the state is in, or undefined when nothing is being waited for. */
export function timeoutFor(load: MapLoad): number | undefined {
  switch (load) {
    case "downloading":
      return CHUNK_TIMEOUT_MS;
    case "loading":
      return MAP_LOAD_TIMEOUT_MS;
    default:
      return undefined;
  }
}

/**
 * The next state. The fallback is final: once the simple map shows, it stays. A late `loaded` (after
 * a timeout) doesn't bring the real map back, so the view never flips twice.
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
    case "created":
      // A new wait with its own, shorter timer. (React's StrictMode creates the map twice.)
      return state.load === "downloading" || state.load === "loading"
        ? { load: "loading", attempt: state.attempt + 1 }
        : state;
    case "style-error":
      // Only while a style is loading; once it has, a stray error leaves the map as it is.
      return state.load === "loading" ? fallback : state;
    case "timeout":
      return timeoutFor(state.load) !== undefined && event.attempt === state.attempt
        ? fallback
        : state;
    case "loaded":
      return { ...state, load: "ready" };
    case "restyle":
      return { load: "loading", attempt: state.attempt + 1 };
    default:
      return state;
  }
}

/** The fields of a MapLibre `error` event that tell a style failure from any other. */
export interface MapErrorEvent {
  readonly error?: unknown;
  readonly sourceId?: unknown;
  readonly source?: unknown;
  readonly tile?: unknown;
}

/** The URL of the request that failed, which MapLibre's AJAXError carries (status 0 if blocked). */
function failedUrl(error: unknown): string | undefined {
  return typeof error === "object" &&
    error !== null &&
    "url" in error &&
    typeof error.url === "string"
    ? error.url
    : undefined;
}

/** The same resource, ignoring any query string or fragment. */
function sameResource(a: string, b: string): boolean {
  try {
    const [first, second] = [new URL(a), new URL(b)];
    return first.origin === second.origin && first.pathname === second.pathname;
  } catch {
    return false;
  }
}

/**
 * Whether a MapLibre `error` event is the style request itself failing, while that style hasn't
 * loaded: its URL is the style's. Sprites, glyphs, tiles and sources failing never count; a style
 * that loads but never finishes is left to the timer.
 */
export function isStyleLoadError(
  event: MapErrorEvent,
  styleUrl: string,
  styleLoaded: boolean,
): boolean {
  if (styleLoaded) {
    return false;
  }
  if (event.sourceId !== undefined || event.source !== undefined || event.tile !== undefined) {
    return false;
  }
  const url = failedUrl(event.error);
  return url !== undefined && sameResource(url, styleUrl);
}
