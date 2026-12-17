import { describe, expect, it } from "vitest";

import { INTRO_KEY, readIntroClosed, saveIntroClosed } from "./intro";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

const broken = {
  getItem: (): string | null => {
    throw new Error("denied");
  },
  setItem: (): void => {
    throw new Error("denied");
  },
};

describe("the intro note's closed state", () => {
  it("is open until it is closed, then stays closed", () => {
    const storage = memoryStorage();
    expect(readIntroClosed(storage)).toBe(false);
    saveIntroClosed(storage);
    expect(storage.items.get(INTRO_KEY)).toBe("closed");
    expect(readIntroClosed(storage)).toBe(true);
  });

  it("is open when storage is missing or refuses access", () => {
    expect(readIntroClosed(undefined)).toBe(false);
    expect(readIntroClosed(broken)).toBe(false);
  });

  it("doesn't throw when saving fails", () => {
    expect(() => saveIntroClosed(broken)).not.toThrow();
    expect(() => saveIntroClosed(undefined)).not.toThrow();
  });
});
