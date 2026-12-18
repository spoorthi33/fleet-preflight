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
