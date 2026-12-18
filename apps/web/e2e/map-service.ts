// The map service, as the browser tests see it. Tests never reach OpenFreeMap: by default the
// fixture answers its style URLs with a tiny style that draws a plain background and asks for
// nothing else, so the real map (routes, radar, markers) still draws.

import type { ConsoleMessage, Route } from "@playwright/test";

import { MAP_STYLES } from "../src/map/style";

export const MAP_ORIGIN = new URL(MAP_STYLES.light).origin;

const STYLE_PATHS = new Set(Object.values(MAP_STYLES).map((url) => new URL(url).pathname));

/** A style URL of the map service, for either theme. */
export function isStyleRequest(url: URL): boolean {
  return url.origin === MAP_ORIGIN && STYLE_PATHS.has(url.pathname);
}

/** A valid style with one background layer, plus anything a test adds. */
export function stubStyle(extra: Record<string, unknown> = {}) {
  return {
    version: 8,
    name: "Stub",
    sources: {},
    layers: [{ id: "background", type: "background", paint: { "background-color": "#eeeeea" } }],
    ...extra,
  };
}

/** Answers a cross-origin style request, as the real service does. */
export async function fulfillStyle(route: Route, style: object): Promise<void> {
  await route.fulfill({ json: style, headers: { "access-control-allow-origin": "*" } });
}

/** Chromium's console line for a request to the map service that the tests aborted. */
export function isBlockedMapRequest(message: ConsoleMessage): boolean {
  return (
    message.text().startsWith("Failed to load resource: net::ERR_BLOCKED_BY_CLIENT") &&
    URL.canParse(message.location().url) &&
    new URL(message.location().url).origin === MAP_ORIGIN
  );
}
