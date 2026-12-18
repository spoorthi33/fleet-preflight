import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { unselectedNearTop } from "./night";

test.use({ opening: true });

/** The opening layer. It is aria-hidden, so it has no role or name to find it by. */
const LAYER = ".opening";

interface OpeningTimes {
  mounted?: number;
  fading?: number;
  removed?: number;
}

declare global {
  interface Window {
    openingTimes: OpeningTimes;
  }
}

/** Records, in the page's own clock, when the layer mounts, starts to fade and leaves. */
function recordOpening(page: Page) {
  return page.addInitScript((selector) => {
    const times: OpeningTimes = {};
    window.openingTimes = times;
    let layer: Element | null = null;
    new MutationObserver(() => {
      const now = performance.now();
      if (layer === null) {
        layer = document.querySelector(selector);
        if (layer !== null) {
          times.mounted = now;
        }
      }
      if (layer !== null && times.fading === undefined && layer.hasAttribute("data-fading")) {
        times.fading = now;
      }
      if (layer !== null && times.removed === undefined && !layer.isConnected) {
        times.removed = now;
      }
    }).observe(document, { childList: true, subtree: true, attributes: true });
  }, LAYER);
}

/** Adds a style sheet to the page's HTML, so it applies before any script runs. */
function addEarlyStyle(page: Page, css: string) {
  return page.route(
    (url) => url.pathname === "/",
    async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      await route.fulfill({
        response,
        body: html.replace("</head>", `<style>${css}</style></head>`),
      });
    },
  );
}

/**
 * Holds the opening on screen: its CSS animations are paused and the page's timers are frozen, so
 * neither the fade's end nor the fallback can remove it while the test acts on it.
 */
async function holdOpening(page: Page) {
  await addEarlyStyle(page, ".opening, .opening * { animation-play-state: paused !important; }");
  const start = Date.parse("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
}

/**
 * Every pressed, expanded or checked control on the whole page (the view switch and the rain switch
 * too), and the Why panel's text, to compare later.
 */
function selectionSnapshot(page: Page) {
  return page.evaluate(() => ({
    states: [...document.querySelectorAll("[aria-pressed], [aria-expanded], [aria-checked]")].map(
      (element) =>
        ["aria-pressed", "aria-expanded", "aria-checked"]
          .map((name) => element.getAttribute(name) ?? "")
          .concat(element.textContent ?? "")
          .join("|"),
    ),
    why: document.querySelector("aside")?.textContent ?? "",
  }));
}

test("plays on the first load, then leaves by itself", async ({ page }) => {
  await recordOpening(page);
  await page.goto("/");
  await expect(page.locator(LAYER)).toBeVisible();
  await expect(page.locator(LAYER)).toHaveCount(0);
  const times = await page.evaluate(() => window.openingTimes);
  // It faded after the drive ended, before it was removed: the normal way out, not the fallback.
  expect(times.mounted).toBeDefined();
  expect(times.fading).toBeGreaterThan(times.mounted ?? Infinity);
  expect(times.removed).toBeGreaterThanOrEqual(times.fading ?? Infinity);
});

test("a click skips it and selects nothing underneath", async ({ page }, testInfo) => {
  await holdOpening(page);
  await page.goto("/");
  const layer = page.locator(LAYER);
  await expect(layer).toBeVisible();

  // Under the layer: a mission that isn't the selected one.
  const target =
    testInfo.project.name === "desktop"
      ? page.getByRole("button", { name: new RegExp(`^${unselectedNearTop("timeline")} `) })
      : page.locator(`main li [data-mission="${unselectedNearTop("cards")}"]`);
  await expect(target).toHaveAttribute(
    testInfo.project.name === "desktop" ? "aria-pressed" : "aria-expanded",
    "false",
  );
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error("The mission under the layer has no box");
  }
  const before = await selectionSnapshot(page);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (testInfo.project.name === "phone") {
    await page.touchscreen.tap(point.x, point.y);
  } else {
    await page.mouse.click(point.x, point.y);
  }

  // Compared once the layer has left the DOM.
  await expect(layer).toHaveCount(0);
  expect(await selectionSnapshot(page)).toEqual(before);
});

test("a key press skips it", async ({ page }) => {
  await holdOpening(page);
  await page.goto("/");
  await expect(page.locator(LAYER)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(LAYER)).toHaveCount(0);
});

test("a reload doesn't replay it; a new tab does", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator(LAYER)).toBeVisible();
  await expect(page.locator(LAYER)).toHaveCount(0);

  await page.reload();
  // Whether it plays is decided in the first render, so once the board is up it would be there.
  await expect(page.getByRole("heading", { level: 1, name: "Fleet Preflight" })).toBeVisible();
  await expect(page.locator(LAYER)).toHaveCount(0);

  const tab = await context.newPage();
  await tab.goto("/");
  await expect(tab.locator(LAYER)).toBeVisible();
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("it never appears and the logo truck is parked", async ({ page }) => {
    await recordOpening(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Fleet Preflight" })).toBeVisible();
    await expect(page.locator(".logo-slot")).toHaveAttribute("data-motion", "parked");
    expect(await page.evaluate(() => window.openingTimes.mounted)).toBeUndefined();
  });
});

test("with animations switched off, the safety net removes it within 3 s", async ({ page }) => {
  await recordOpening(page);
  await addEarlyStyle(page, "*, *::before, *::after { animation: none !important; }");
  await page.goto("/");
  // goto resolves before the app mounts (main.tsx awaits its imports), so wait for the layer first.
  await expect(page.locator(LAYER)).toBeAttached();
  await expect(page.locator(LAYER)).toHaveCount(0, { timeout: 10_000 });
  const { mounted, fading, removed } = await page.evaluate(() => window.openingTimes);
  if (mounted === undefined || removed === undefined) {
    throw new Error(`Missing times: ${JSON.stringify({ mounted, removed })}`);
  }
  // No animation ran, so it never faded: the 2.5 s fallback removed it.
  expect(fading).toBeUndefined();
  expect(removed - mounted).toBeGreaterThan(2000);
  expect(removed - mounted).toBeLessThan(3000);
});
