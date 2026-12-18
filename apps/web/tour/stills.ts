// The README screenshots (light and dark, desktop and phone) and the link preview image, from a
// fresh build. The board is shown as it opens, with rain on, the intro note closed and the opening
// skipped. Motion is reduced, so the logo truck is parked and every shot is the same each run.
//
//   pnpm stills
//
// `pnpm tour` takes these too, so it rebuilds every image. A failed run writes none of them.

import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import type { Theme } from "../src/theme.ts";
import { boardContext, noArguments, root, serveBuild, web, ORIGIN } from "./browser.ts";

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
  // Link previews cache this image by URL: when it changes, bump `?v=` on og:image and twitter:image in
  // index.html (and in src/page-meta.test.ts).
  {
    path: join(web, "public/og-image.png"),
    theme: "dark",
    viewport: { width: 1200, height: 630 },
    phone: false,
  },
];

/** The board is up in the right theme: rain on, 4 blocked, the first blocked mission open. */
async function boardReady(page: Page, theme: Theme, phone: boolean): Promise<void> {
  await page.getByRole("heading", { level: 1, name: "Fleet Preflight" }).waitFor();
  const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  if (dark !== (theme === "dark")) {
    throw new Error(`The page isn't in the ${theme} theme`);
  }
  const rain = await page
    .getByRole("switch", { name: "Rain forecast" })
    .getAttribute("aria-checked");
  if (rain !== "true") {
    throw new Error("The Rain forecast switch isn't on");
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

/** A still taken and checked, not yet written. */
export interface Shot {
  readonly path: string;
  readonly png: Buffer;
}

/**
 * Takes every still and checks it (page errors, size), writing nothing: `writeStills` does that, so
 * a failed run leaves every image as it was.
 */
export async function takeStills(browser: Browser): Promise<readonly Shot[]> {
  const shots: Shot[] = [];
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
      const png = await page.screenshot();
      const name = still.path.slice(root.length + 1);
      if (errors.length > 0) {
        throw new Error(`Page errors in ${name}:\n${errors.join("\n")}`);
      }
      if (png.length > MAX_BYTES) {
        throw new Error(`${name} would be ${png.length} bytes, over ${MAX_BYTES}`);
      }
      shots.push({ path: still.path, png });
    } finally {
      // oxlint-disable-next-line no-await-in-loop
      await context.close();
    }
  }
  return shots;
}

/** Writes stills that all passed their checks. */
export function writeStills(shots: readonly Shot[]): void {
  for (const { path, png } of shots) {
    writeFileSync(path, png);
    console.log(`Wrote ${path.slice(root.length + 1)} (${(png.length / 1000).toFixed(0)} KB)`);
  }
}

if (import.meta.main) {
  noArguments(process.argv.slice(2), "pnpm stills");
  const stop = await serveBuild();
  try {
    const browser = await chromium.launch();
    try {
      writeStills(await takeStills(browser));
    } finally {
      await browser.close();
    }
  } finally {
    stop();
  }
}
