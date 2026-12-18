// Whether to play the opening screen and how the logo truck arrives. The opening plays once per tab
// session. When storage doesn't work we can't remember that it played, so it doesn't play at all:
// replaying it on every load would be worse than never showing it.

export const OPENING_KEY = "fleet-preflight-opening";
const PROBE_KEY = `${OPENING_KEY}-probe`;

type OpeningStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface OpeningSeen {
  readonly storageWorks: boolean;
  readonly alreadySeen: boolean;
}

export type LogoTruckMode = "parked" | "drive-now" | "drive-after-opening";

/** sessionStorage, or nothing when the browser refuses access to it. */
export function sessionStore(): OpeningStorage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** Whether the visitor asked the system for less motion. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Whether this tab already saw the opening, and whether storage works at all. Storage works only if
 * a write can be read back (some browsers allow reads but throw or drop writes).
 */
export function readOpeningSeen(storage: OpeningStorage | undefined): OpeningSeen {
  if (storage === undefined) {
    return { storageWorks: false, alreadySeen: false };
  }
  try {
    if (storage.getItem(OPENING_KEY) === "seen") {
      return { storageWorks: true, alreadySeen: true };
    }
    storage.setItem(PROBE_KEY, "1");
    const readBack = storage.getItem(PROBE_KEY) === "1";
    storage.removeItem(PROBE_KEY);
    return { storageWorks: readBack, alreadySeen: false };
  } catch {
    return { storageWorks: false, alreadySeen: false };
  }
}

/** Remembers for this tab that the opening played. Failures are ignored. */
export function saveOpeningSeen(storage: OpeningStorage | undefined): void {
  try {
    storage?.setItem(OPENING_KEY, "seen");
  } catch {
    // Checked a moment ago by readOpeningSeen; if it fails now the opening may play again.
  }
}

export function shouldPlayOpening(input: {
  readonly reducedMotion: boolean;
  readonly alreadySeen: boolean;
  readonly storageWorks: boolean;
}): boolean {
  return !input.reducedMotion && input.storageWorks && !input.alreadySeen;
}

export function logoTruckMode(input: {
  readonly reducedMotion: boolean;
  readonly openingPlays: boolean;
}): LogoTruckMode {
  if (input.reducedMotion) {
    return "parked";
  }
  return input.openingPlays ? "drive-after-opening" : "drive-now";
}

/** What the app bar's truck does right now: hidden until its turn, driving in, or parked still. */
export type LogoMotion = "hidden" | "drive" | "parked";

/** `openingLetGo` turns true when the opening starts to fade, is skipped or times out. */
export function logoMotion(mode: LogoTruckMode, openingLetGo: boolean): LogoMotion {
  if (mode === "drive-after-opening") {
    return openingLetGo ? "drive" : "hidden";
  }
  return mode === "drive-now" ? "drive" : "parked";
}

/**
 * When the opening layer may leave. A press that started on the layer keeps it until that press's
 * click lands on it (or the press is cancelled), so no part of a tap reaches the board underneath.
 * The component waits at most PRESS_WAIT_MS for that after the layer is due to go.
 */
export const PRESS_WAIT_MS = 500;

export interface LayerState {
  /** A press started on the layer and its click hasn't arrived yet. */
  readonly pressing: boolean;
  /** The fade ended or the fallback fired while a press was held. */
  readonly due: boolean;
}

export type LayerEvent =
  | "pointerdown" // on the layer
  | "click" // any click: skips
  | "keydown" // any key: skips
  | "pointercancel"
  | "due" // the fade ended, or the fallback timer fired
  | "press-timeout"; // PRESS_WAIT_MS passed after "due" with the press still held

export const LAYER_START: LayerState = { pressing: false, due: false };

export function nextLayer(
  state: LayerState,
  event: LayerEvent,
): { readonly state: LayerState; readonly remove: boolean } {
  if (event === "pointerdown") {
    return { state: { ...state, pressing: true }, remove: false };
  }
  if (event === "pointercancel") {
    return { state: { pressing: false, due: state.due }, remove: state.due };
  }
  if (event === "due" && state.pressing) {
    return { state: { ...state, due: true }, remove: false };
  }
  // A click or key skips; "due" with no press held, or the press waited long enough.
  return { state: LAYER_START, remove: true };
}
