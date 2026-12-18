import type { Page } from "@playwright/test";

import { networkLanes, terminalsOf } from "../src/board/network";
import { mapSummary, rainLabels } from "../src/map/labels";
import { MAP_STYLES } from "../src/map/style";
import { expect, test } from "./fixtures";
import { fulfillStyle, isStyleRequest, MAP_ORIGIN, stubStyle } from "./map-service";
import { boardWithRain } from "./night";

const FALLBACK_NOTE = "Map service unavailable, showing the simple map.";

/** Marker text in the order the map adds them: terminal names, then a badge per route. */
function markerTexts(rainOnCorridorA: boolean): string[] {
  const { night } = boardWithRain(rainOnCorridorA);
  return [
    ...terminalsOf(night),
    ...networkLanes(night).map((each) => `${each.lane.corridor} · ${each.missions}`),
  ];
}

async function openNetwork(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Network", exact: true }).click();
}

/** Requests the page made that were aborted or failed, as URLs. */
function failedRequests(page: Page): URL[] {
  const failed: URL[] = [];
  page.on("requestfailed", (request) => failed.push(new URL(request.url())));
  return failed;
}

/** The real map has drawn: its canvas, every marker, and no loading cover or fallback. */
async function expectRealMap(page: Page, rainOnCorridorA: boolean) {
  const { night } = boardWithRain(rainOnCorridorA);
  await expect(page.getByRole("img", { name: mapSummary(night) })).toBeVisible();
  await expect(page.locator(".maplibregl-marker")).toHaveText(markerTexts(rainOnCorridorA));
  await expect(page.getByText("Loading map…")).toHaveCount(0);
  await expect(page.getByText(FALLBACK_NOTE)).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Network map" })).toHaveCount(0);
}

test("the real map names every terminal and badges every route", async ({ page }) => {
  const rainLabel = rainLabels(boardWithRain(true).night);
  expect(rainLabel).toHaveLength(1);
  expect(rainLabels(boardWithRain(false).night)).toEqual([]);

  await openNetwork(page);
  await expectRealMap(page, true);
  await expect(page.getByText(rainLabel[0] ?? "")).toBeVisible();

  await page.getByRole("switch", { name: "Rain on Corridor A" }).click();
  await expectRealMap(page, false);
  await expect(page.getByText(rainLabel[0] ?? "")).toHaveCount(0);
});

test("a theme switch swaps the base style and keeps the real map", async ({ page }) => {
  const styles: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (isStyleRequest(url)) {
      styles.push(url.href);
    }
  });
  await openNetwork(page);
  await expectRealMap(page, true);

  await page.getByRole("button", { name: /^Theme: / }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  await expect.poll(() => styles).toEqual([MAP_STYLES.light, MAP_STYLES.dark]);
  await expectRealMap(page, true);
});

test.describe("with reduced motion at first", () => {
  test.use({ reducedMotion: "reduce" });

  test("when motion stops, the radar goes back to where it started", async ({ page }) => {
    await openNetwork(page);
    await expectRealMap(page, true);
    const box = await page.locator(".maplibregl-canvas").boundingBox();
    if (box === null) {
      throw new Error("The map canvas has no box");
    }
    // The canvas without its corners: the card's rounded, anti-aliased border sits over them and
    // can repaint one colour level off on the phone, with the radar unchanged.
    const inset = 4;
    const clip = {
      x: box.x + inset,
      y: box.y + inset,
      width: box.width - 2 * inset,
      height: box.height - 2 * inset,
    };
    const shot = () => page.screenshot({ clip });
    const still = await shot();

    // Motion on: the radar sways, so the map changes.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(async () => (await shot()).equals(still)).toBe(false);

    // Motion off again: the radar is back exactly where it was.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(async () => (await shot()).equals(still)).toBe(true);
  });
});

test.describe("map service down", () => {
  test.use({ mapService: "blocked" });

  test("the simple map takes over when the style can't load", async ({ page }) => {
    const failed = failedRequests(page);
    await openNetwork(page);

    await expect(page.getByText(FALLBACK_NOTE)).toBeVisible();
    await expect(page.getByRole("img", { name: "Network map" })).toBeVisible();
    await expect(page.locator(".maplibregl-map")).toHaveCount(0);
    expect(failed.filter(isStyleRequest)).toHaveLength(1);
  });

  test("a missing sprite or glyphs don't take the real map down", async ({ page }) => {
    // The style loads; its sprite and glyphs are aborted (the fixture blocks the rest of the host).
    // A symbol layer with text over a point makes the map ask for glyphs. MapLibre 6.22 fires
    // `style.load` before the sprite request settles, so these failures land after the map is ready;
    // which errors count before ready is covered by the `isStyleLoadError` unit tests.
    await page.route(isStyleRequest, (route) =>
      fulfillStyle(
        route,
        stubStyle({
          sprite: `${MAP_ORIGIN}/sprites/stub/sprite`,
          glyphs: `${MAP_ORIGIN}/fonts/{fontstack}/{range}.pbf`,
          sources: {
            point: {
              type: "geojson",
              data: { type: "Point", coordinates: [-80.6495, 41.0998] },
            },
          },
          layers: [
            { id: "background", type: "background", paint: { "background-color": "#eeeeea" } },
            {
              id: "text",
              type: "symbol",
              source: "point",
              layout: { "text-field": "Stub", "text-font": ["Stub Regular"] },
            },
          ],
        }),
      ),
    );
    const failed = failedRequests(page);
    await openNetwork(page);

    await expectRealMap(page, true);
    await expect
      .poll(() => failed.map((url) => url.pathname.split("/")[1]).toSorted())
      .toEqual(expect.arrayContaining(["fonts", "sprites"]));
    // Both failures have arrived and the real map is still up.
    await expectRealMap(page, true);
  });
});
