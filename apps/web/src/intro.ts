// Whether the visitor closed the intro note. Once closed it stays closed; storage failures leave it
// open, which is the safe side for a first-time visitor.

export const INTRO_KEY = "fleet-preflight-intro";

type IntroStorage = Pick<Storage, "getItem" | "setItem">;

export function readIntroClosed(storage: IntroStorage | undefined): boolean {
  try {
    return storage?.getItem(INTRO_KEY) === "closed";
  } catch {
    return false;
  }
}

export function saveIntroClosed(storage: IntroStorage | undefined): void {
  try {
    storage?.setItem(INTRO_KEY, "closed");
  } catch {
    // Private browsing or storage turned off: the note stays closed until the page reloads.
  }
}
