import { useEffect, useState } from "react";

import type { ThemeChoice } from "../theme";
import {
  applyTheme,
  browserStorage,
  readThemeChoice,
  resolveTheme,
  saveThemeChoice,
} from "../theme";

const CHOICES: readonly { readonly choice: ThemeChoice; readonly label: string }[] = [
  { choice: "system", label: "System" },
  { choice: "light", label: "Light" },
  { choice: "dark", label: "Dark" },
];

/** System | Light | Dark, as a radio group: every option visible, arrow keys move between them. */
export function ThemeControl() {
  const [choice, setChoice] = useState(() => readThemeChoice(browserStorage()));

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => applyTheme(document.documentElement, resolveTheme(choice, media.matches));
    apply();
    if (choice !== "system") {
      return undefined;
    }
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [choice]);

  const choose = (next: ThemeChoice) => {
    setChoice(next);
    saveThemeChoice(browserStorage(), next);
  };

  return (
    <fieldset className="flex items-center gap-2 text-sm">
      <legend className="sr-only">Theme</legend>
      <span aria-hidden="true" className="text-muted">
        Theme
      </span>
      <div className="flex rounded border border-muted p-0.5">
        {CHOICES.map((each) => (
          <label
            key={each.choice}
            className="flex min-h-7 min-w-12 cursor-pointer items-center justify-center rounded px-2 has-checked:bg-accent has-checked:font-medium has-checked:text-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name="theme"
              value={each.choice}
              checked={choice === each.choice}
              onChange={() => choose(each.choice)}
              className="sr-only"
            />
            {each.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
