import { describe, expect, it } from "vitest";

import { readThemeChoice, resolveTheme, saveThemeChoice, THEME_KEY } from "./theme";

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const broken = {
  getItem: (): string | null => {
    throw new Error("denied");
  },
  setItem: (): void => {
    throw new Error("denied");
  },
  removeItem: (): void => {
    throw new Error("denied");
  },
};

describe("readThemeChoice", () => {
  it("reads a saved light or dark", () => {
    expect(readThemeChoice(memoryStorage({ [THEME_KEY]: "dark" }))).toBe("dark");
    expect(readThemeChoice(memoryStorage({ [THEME_KEY]: "light" }))).toBe("light");
  });

  it("follows the system when nothing valid is saved or storage fails", () => {
    expect(readThemeChoice(memoryStorage())).toBe("system");
    expect(readThemeChoice(memoryStorage({ [THEME_KEY]: "purple" }))).toBe("system");
    expect(readThemeChoice(broken)).toBe("system");
    expect(readThemeChoice(undefined)).toBe("system");
  });
});

describe("saveThemeChoice", () => {
  it("saves light or dark, and forgets the choice for system", () => {
    const storage = memoryStorage();
    saveThemeChoice(storage, "dark");
    expect(storage.items.get(THEME_KEY)).toBe("dark");
    saveThemeChoice(storage, "system");
    expect(storage.items.has(THEME_KEY)).toBe(false);
  });

  it("never throws when storage fails", () => {
    expect(() => saveThemeChoice(broken, "dark")).not.toThrow();
    expect(() => saveThemeChoice(broken, "system")).not.toThrow();
    expect(() => saveThemeChoice(undefined, "light")).not.toThrow();
  });
});

describe("resolveTheme", () => {
  it("follows the system only for system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});
