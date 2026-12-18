// The README screenshots (light and dark, desktop and phone) and the link preview image, from a
// fresh build. The board is shown as it opens, with rain on, the intro note closed and the opening
// skipped. Motion is reduced, so the logo truck is parked and every shot is the same each run.
//
//   pnpm stills
//
// `pnpm tour` runs this too, so it rebuilds every image.

import { statSync } from "node:fs";
import { join } from "node:path";

import { chromium } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import type { Theme } from "../src/theme.ts";
import { boardContext, root, serveBuild, web, ORIGIN } from "./browser.ts";

/** Each image stays under this, so the README and the link preview load quickly. */
const MAX_BYTES = 300_000;

interface Still {
  readonly path: string;
  readonly theme: Theme;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly phone: boolean;
}

const STILLS: readonly Still[] = [
  ...(["light", "dark"] as const).flatMap((theme) => {
    const suffix = theme === "dark" ? "-dark" : "";
    return [
      {
        path: join(root, `docs/images/board-1440${suffix}.png`),
        theme,
        viewport: { width: 1440, height: 900 },
        phone: false,
      },
      {
        path: join(root, `docs/images/board-390${suffix}.png`),
        theme,
        viewport: { width: 390, height: 844 },
        phone: true,
      },
    ];
  }),
  {
    path: join(web, "public/og-image.png"),
    theme: "dark",
    viewport: { width: 1200, height: 630 },
    phone: false,
  },
];

/** The board is up, in the right theme, with rain on, 4 blocked and the first blocked mission open. */
async function boardReady(page: Page, theme: Theme, phone: boolean): Promise<void> {
  await page.getByRole("heading", { level: 1, name: "Fleet Preflight" }).waitFor();
  const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  if (dark !== (theme === "dark")) {
    throw new Error(`The page isn't in the ${theme} theme`);
  }
  const rain = await page
    .getByRole("switch", { name: "Rain on Corridor A" })
    .getAttribute("aria-checked");
  if (rain !== "true") {
    throw new Error("Rain on Corridor A isn't on");
  }
  const blocked = await page
    .getByRole("list", { name: "Missions by status" })
    .getByRole("listitem")
    .first()
    .textContent();
  if (Number.parseInt(blocked ?? "", 10) !== 4) {
    throw new Error(`Expected 4 blocked missions, the page shows "${blocked}"`);
  }
  // The open mission: the Why panel on desktop, an expanded card on a phone.
  await (phone
    ? page.locator('main [aria-expanded="true"]').first().waitFor()
    : page.getByRole("complementary").getByRole("region", { name: "Why", exact: true }).waitFor());
  await page.evaluate(() => document.fonts.ready);
}

export async function makeStills(browser: Browser): Promise<void> {
  for (const still of STILLS) {
    // oxlint-disable-next-line no-await-in-loop -- one context at a time keeps the shots steady
    const context = await boardContext(browser, {
      theme: still.theme,
      opening: false,
      viewport: still.viewport,
      phone: still.phone,
      reducedMotion: "reduce",
    });
    try {
      // oxlint-disable-next-line no-await-in-loop
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // oxlint-disable-next-line no-await-in-loop
      await page.goto(ORIGIN);
      // oxlint-disable-next-line no-await-in-loop
      await boardReady(page, still.theme, still.phone);
      // oxlint-disable-next-line no-await-in-loop
      await page.screenshot({ path: still.path });
      if (errors.length > 0) {
        throw new Error(`Page errors:\n${errors.join("\n")}`);
      }
    } finally {
      // oxlint-disable-next-line no-await-in-loop
      await context.close();
    }
    const bytes = statSync(still.path).size;
    const name = still.path.slice(root.length + 1);
    console.log(`Wrote ${name} (${(bytes / 1000).toFixed(0)} KB)`);
    if (bytes > MAX_BYTES) {
      throw new Error(`${name} is ${bytes} bytes, over ${MAX_BYTES}`);
    }
  }
}

if (import.meta.main) {
  const stop = await serveBuild();
  try {
    const browser = await chromium.launch();
    try {
      await makeStills(browser);
    } finally {
      await browser.close();
    }
  } finally {
    stop();
  }
}
