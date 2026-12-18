import { useSyncExternalStore } from "react";

import type { Theme } from "../theme";

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/**
 * The theme on the page right now, as ThemeControl applied it (the `dark` class on <html>). Follows
 * every change, including the system's when the choice is "system".
 */
export function useTheme(): Theme {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
    () => "light",
  );
}
