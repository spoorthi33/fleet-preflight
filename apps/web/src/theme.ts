// The theme choice: follow the system, or always light or dark. index.html runs the same logic
// inline before first paint (same storage key), so the page never flashes the wrong theme.

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_KEY = "fleet-preflight-theme";

type ThemeStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** localStorage, or nothing when the browser refuses access to it. */
export function browserStorage(): ThemeStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** The saved choice; "system" when there is none, it is unreadable or it is not a choice. */
export function readThemeChoice(storage: ThemeStorage | undefined): ThemeChoice {
  try {
    const saved = storage?.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

/** Saves light or dark; "system" removes the saved choice. Storage failures are ignored. */
export function saveThemeChoice(storage: ThemeStorage | undefined, choice: ThemeChoice): void {
  try {
    if (choice === "system") {
      storage?.removeItem(THEME_KEY);
    } else {
      storage?.setItem(THEME_KEY, choice);
    }
  } catch {
    // Private browsing or storage turned off: the choice lasts until the page reloads.
  }
}

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): Theme {
  if (choice === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return choice;
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}
