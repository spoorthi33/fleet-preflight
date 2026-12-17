import type { LucideIcon } from "lucide-react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import type { KeyboardEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { menuIndexAfterKey } from "../menu";
import type { ThemeChoice } from "../theme";
import {
  applyTheme,
  browserStorage,
  readThemeChoice,
  resolveTheme,
  saveThemeChoice,
} from "../theme";

const CHOICES = [
  { choice: "system", label: "System", Icon: Monitor },
  { choice: "light", label: "Light", Icon: Sun },
  { choice: "dark", label: "Dark", Icon: Moon },
] as const satisfies readonly {
  readonly choice: ThemeChoice;
  readonly label: string;
  readonly Icon: LucideIcon;
}[];

function indexOf(choice: ThemeChoice): number {
  return CHOICES.findIndex((each) => each.choice === choice);
}

/**
 * An icon button showing the current theme, which opens a menu: System, Light, Dark (WAI-ARIA menu
 * button). Arrow keys, Home and End move; Enter or Space chooses; Escape closes and returns focus.
 */
export function ThemeControl() {
  const [choice, setChoice] = useState(() => readThemeChoice(browserStorage()));
  // The focused item while the menu is open; undefined while it is closed.
  const [active, setActive] = useState<number | undefined>(undefined);
  const menuId = useId();
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const open = active !== undefined;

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

  useEffect(() => {
    if (active !== undefined) {
      items.current[active]?.focus();
    }
  }, [active]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    // A click or tap outside closes the menu. Focus follows the click, as anywhere on the page: onto
    // the control clicked, or off every control for empty space.
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !container.current?.contains(event.target)) {
        setActive(undefined);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  /**
   * Focus moves to the button before the menu goes, every time: removing the item that has focus
   * drops it to <body> (Safari and Firefox don't focus a clicked button).
   */
  const close = () => {
    button.current?.focus();
    setActive(undefined);
  };

  const choose = (next: ThemeChoice) => {
    setChoice(next);
    saveThemeChoice(browserStorage(), next);
    close();
  };

  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(event.key === "ArrowDown" ? indexOf(choice) : CHOICES.length - 1);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (active === undefined) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "Tab") {
      // Not prevented: the browser's Tab then moves on from the button to the next control.
      close();
      return;
    }
    const next = menuIndexAfterKey(event.key, active, CHOICES.length);
    if (next !== undefined) {
      event.preventDefault();
      setActive(next);
    }
  };

  const current = CHOICES[indexOf(choice)] ?? CHOICES[0];

  return (
    <div ref={container} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Theme: ${current.label}`}
        onClick={() => (open ? close() : setActive(indexOf(choice)))}
        onKeyDown={onButtonKeyDown}
        className="flex size-8 items-center justify-center rounded border border-border text-fg hover:bg-surface-2"
      >
        <current.Icon aria-hidden="true" size={16} />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Theme"
          // Focus goes to the items, never to the menu itself.
          tabIndex={-1}
          onKeyDown={onMenuKeyDown}
          className="absolute top-full right-0 z-30 mt-1 flex w-36 flex-col rounded border border-border bg-surface p-1 text-sm shadow-lg"
        >
          {CHOICES.map((each, index) => (
            <button
              key={each.choice}
              ref={(element) => {
                items.current[index] = element;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={each.choice === choice}
              tabIndex={index === active ? 0 : -1}
              onClick={() => choose(each.choice)}
              className="flex min-h-8 items-center gap-2 rounded px-2 text-left hover:bg-surface-2 focus-visible:bg-surface-2"
            >
              <each.Icon aria-hidden="true" size={14} className="text-muted" />
              <span className="flex-1">{each.label}</span>
              {each.choice === choice && <Check aria-hidden="true" size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
