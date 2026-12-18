import { describe, expect, it } from "vitest";

import html from "../index.html?raw";

// Guards against a broken link preview or favicon: link scrapers need absolute URLs, and every file
// the page points at must be in public/ so Vite copies it into the build.
const LIVE_URL = "https://fleet-preflight.vercel.app";
const publicFiles = Object.keys(import.meta.glob("../public/*")).map((path) =>
  path.replace("../public", ""),
);

function attribute(selector: RegExp): string | undefined {
  return selector.exec(html)?.[1];
}

function meta(key: string): string | undefined {
  return attribute(new RegExp(`(?:property|name)="${key}"\\s+content="([^"]*)"`));
}

describe("page metadata", () => {
  it("gives absolute og:url and image URLs on the live site", () => {
    expect(meta("og:url")).toBe(`${LIVE_URL}/`);
    expect(meta("og:image")).toBe(`${LIVE_URL}/og-image.png?v=2`);
    expect(meta("twitter:image")).toBe(`${LIVE_URL}/og-image.png?v=2`);
  });

  it("points the preview image at a file in public/", () => {
    expect(publicFiles).toContain(new URL(meta("og:image") ?? "").pathname);
  });

  it("points every icon link at a file in public/", () => {
    const icons = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(icons).toEqual(["/favicon.svg", "/apple-touch-icon.png"]);
    for (const icon of icons) {
      expect(publicFiles).toContain(icon);
    }
  });

  it("has a description and a theme color for each scheme", () => {
    expect(meta("description")).toMatch(/driverless trucks/);
    expect(html).toContain(
      'name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)"',
    );
    expect(html).toContain(
      'name="theme-color" content="#151a21" media="(prefers-color-scheme: dark)"',
    );
  });
});
