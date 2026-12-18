// Records the README's tour GIF: builds the app, serves it with `vite preview`, drives it in
// Chromium with a fake cursor, captions and arrows drawn over it, then turns the video into
// docs/images/tour.gif (and a full-size tour.mp4 in apps/web/tour-output/, which git ignores).
//
//   pnpm tour
//
// A local tool, not a test: it loads the real map tiles, so it needs the network and ffmpeg. Every
// number in a caption is read back from the page first, so a changed demo night stops the script
// instead of producing a wrong GIF.

import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import type { BrowserContext, Locator, Page, Request } from "@playwright/test";

import type { Box } from "./overlay.ts";
import { installOverlay } from "./overlay.ts";

const PORT = 4174;
const ORIGIN = `http://localhost:${PORT}`;
const SIZE = { width: 1280, height: 800 };
/** 8 MB. Sizes here are in decimal MB (1,000,000 bytes). */
const MAX_BYTES = 8_000_000;
/**
 * Tried in order until the GIF fits under MAX_BYTES. The opening's full-screen rain streaks change
 * every pixel in every frame, so it costs the most; in 2026-12 the first setting fit, at about 7.4 MB.
 */
const GIF_SETTINGS = [
  { fps: 12, width: 960 },
  { fps: 10, width: 960 },
  { fps: 10, width: 800 },
  { fps: 8, width: 800 },
] as const;
/** How long a caption stays up. Never under 2 s, so it can be read. */
const READ_MS = 2200;
/** Over this, the GIF isn't written: shorten READ_MS (never under 2000) instead. */
const TARGET_SECONDS = 35;

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(web, "../..");
const output = join(web, "tour-output");
const gifPath = join(root, "docs/images/tour.gif");

// Elapsed time for pacing a recording, not domain time (the Temporal rule is for domain time), so
// performance.now(): monotonic, unlike Date.now().
const now = () => performance.now();
const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(2)} MB`;

function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Whether anything answers at `url`. */
async function answers(url: string): Promise<boolean> {
  try {
    await fetch(url);
    return true;
  } catch {
    return false;
  }
}

/** Waits for the server to answer; fails at once if it exits first (a busy port, for one). */
async function waitForServer(
  url: string,
  timeoutMs: number,
  exited: () => string | undefined,
): Promise<void> {
  const deadline = now() + timeoutMs;
  while (now() < deadline) {
    const exit = exited();
    if (exit !== undefined) {
      throw new Error(`vite preview exited (${exit}) before it answered at ${url}`);
    }
    try {
      // oxlint-disable-next-line no-await-in-loop -- polling one server, one try at a time
      if ((await fetch(url)).ok) {
        return;
      }
    } catch {
      // Not up yet.
    }
    // oxlint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`vite preview didn't answer at ${url} within ${timeoutMs} ms`);
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error(`No box for ${locator.toString()}`);
  }
  return box;
}

/** The leading number of a status chip, such as 4 from "4Blocked". */
async function chipCount(chip: Locator): Promise<number> {
  return Number.parseInt((await chip.textContent()) ?? "", 10);
}

function expectNumber(what: string, actual: number, expected: number): void {
  if (actual !== expected) {
    throw new Error(`The caption says ${expected} ${what}, but the page shows ${actual}`);
  }
}

/** Anything not to the app's own server: the map service, once Speed Insights is blocked. */
const isMapService = (request: Request) => new URL(request.url()).origin !== ORIGIN;

/** A vector tile, by its z/x/y path. */
const isTile = (url: URL) => /\/\d+\/\d+\/\d+\.pbf$/.test(url.pathname);

/**
 * Tracks the map service's requests (style, sprites, glyphs and tiles: anything not to the app's own
 * server). The returned wait resolves once at least one tile was asked for and none of these requests
 * has been in flight for `quietMs`, or after `capMs`. Context-level events include the tiles MapLibre
 * asks for (checked by a probe while fixing the P0-12 review).
 */
function mapQuiet(context: BrowserContext, quietMs: number, capMs: number): () => Promise<void> {
  const inFlight = new Set<Request>();
  let tiles = 0;
  let lastChange = now();
  const add = (request: Request) => {
    if (isMapService(request)) {
      inFlight.add(request);
      tiles += isTile(new URL(request.url())) ? 1 : 0;
      lastChange = now();
    }
  };
  const remove = (request: Request) => {
    if (inFlight.delete(request)) {
      lastChange = now();
    }
  };
  context.on("request", add);
  context.on("requestfinished", remove);
  context.on("requestfailed", remove);
  return async () => {
    const deadline = now() + capMs;
    // The listeners above change these while this waits.
    const settled = () => tiles > 0 && inFlight.size === 0 && now() - lastChange >= quietMs;
    while (now() < deadline && !settled()) {
      // oxlint-disable-next-line no-await-in-loop -- polling until the map service goes quiet
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    context.off("request", add);
    context.off("requestfinished", remove);
    context.off("requestfailed", remove);
    if (tiles === 0 || inFlight.size > 0) {
      console.warn(
        `Map tiles not settled after ${capMs} ms (${tiles} tiles asked for, ${inFlight.size} in flight); going on.`,
      );
    }
  };
}

class Tour {
  private cursor = { x: SIZE.width * 0.62, y: SIZE.height * 0.55 };
  private readonly page: Page;
  /** When the tour started, to print when each caption is up (for checking frames). */
  start = now();

  constructor(page: Page) {
    this.page = page;
  }

  /** Prints the seconds since the start, with a label. */
  mark(label: string): void {
    console.log(`${((now() - this.start) / 1000).toFixed(1).padStart(5)} s  ${label}`);
  }

  hold(ms: number): Promise<void> {
    return this.page.waitForTimeout(ms);
  }

  /** Shows a caption centred on a point, with an arrow to `target` if given, and holds it. */
  async say(text: string, at?: { x: number; y: number }, target?: Box, bend = 1): Promise<void> {
    await this.page.evaluate(
      (args) => {
        window.tour.caption(args.text, args.at?.x, args.at?.y);
        window.tour.arrow(args.target ?? null, args.bend);
      },
      { text, at, target, bend },
    );
    await this.hold(300);
    this.mark(text);
    await this.hold(READ_MS - 300);
  }

  async quiet(): Promise<void> {
    await this.page.evaluate(() => {
      window.tour.caption(null);
      window.tour.arrow(null);
    });
    await this.hold(250);
  }

  /** Glides the fake cursor and the real mouse to the middle of `target`, then clicks there. */
  async click(target: Locator, glideMs = 800): Promise<void> {
    const box = await boxOf(target);
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await this.page.evaluate(
      (args) => window.tour.cursorTo(args.point.x, args.point.y, args.glideMs),
      {
        point,
        glideMs,
      },
    );
    await this.page.mouse.move(point.x, point.y, { steps: Math.max(1, Math.round(glideMs / 16)) });
    await this.hold(120);
    await this.page.evaluate((at) => window.tour.ripple(at.x, at.y), point);
    await this.page.mouse.click(point.x, point.y);
    this.cursor = point;
  }

  /** Shows the cursor where it last was, before it first moves. */
  async showCursor(): Promise<void> {
    await this.page.evaluate((at) => window.tour.cursorTo(at.x, at.y, 0), this.cursor);
  }
}

async function record(
  videoDir: string,
): Promise<{ video: string; startSeconds: number; tourSeconds: number }> {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: SIZE,
      deviceScaleFactor: 1,
      colorScheme: "light",
      reducedMotion: "no-preference",
      recordVideo: { dir: videoDir, size: SIZE },
    });
    // Speed Insights: its script is answered with nothing, and its hosts are never reached.
    await context.route(
      (url) => url.origin === ORIGIN && url.pathname.startsWith("/_vercel/"),
      (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }),
    );
    await context.route(
      (url) => /(^|\.)vercel-(scripts|insights)\.com$/.test(url.hostname),
      (route) => route.abort("blockedbyclient"),
    );
    // A light theme, and the intro note closed so the board has room. sessionStorage stays empty,
    // so the opening still plays.
    await context.addInitScript((origin) => {
      if (location.origin === origin) {
        localStorage.setItem("fleet-preflight-theme", "light");
        localStorage.setItem("fleet-preflight-intro", "closed");
      }
    }, ORIGIN);
    await context.addInitScript(installOverlay, ORIGIN);

    const page = await context.newPage();
    // The video starts with the page.
    const created = now();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const tour = new Tour(page);

    // 1. The opening. The video is trimmed to start when it appears, less a frame or two for the
    // polling delay, so the blank page before the app mounts is cut.
    await page.goto(ORIGIN);
    await page.locator(".opening").waitFor({ state: "attached" });
    const started = now() - 80;
    tour.start = started;
    await page.locator(".opening").waitFor({ state: "detached", timeout: 10_000 });
    await tour.hold(400);

    // 2. The board.
    const timeline = page.getByRole("region", { name: "Timeline by truck" });
    const trucks = await timeline.locator("ol > li").count();
    const trips =
      (await timeline.getByRole("button", { pressed: true }).count()) +
      (await timeline.getByRole("button", { pressed: false }).count());
    expectNumber("trucks", trucks, 10);
    expectNumber("trips", trips, 15);
    await tour.say("One stormy night: 10 trucks, 15 trips", { x: 470, y: 700 });
    const rainBand = timeline.locator("p", { hasText: /^Rain · Corridor A/ });
    const rainBox = await boxOf(rainBand);
    await tour.say(
      "Rain on corridor A",
      { x: rainBox.x + rainBox.width / 2 - 60, y: rainBox.y + rainBox.height + 150 },
      rainBox,
    );

    // 3. What can't run, and why.
    const blocked = page
      .getByRole("list", { name: "Missions by status" })
      .getByRole("listitem")
      .first();
    expectNumber("blocked trips", await chipCount(blocked), 4);
    const blockedBox = await boxOf(blocked);
    await tour.say(
      "4 trips can't run",
      { x: blockedBox.x - 150, y: blockedBox.y + 130 },
      blockedBox,
      -1,
    );
    const panel = page.getByRole("complementary");
    const why = panel.getByRole("region", { name: "Why", exact: true });
    const whyBox = await boxOf(why);
    await tour.say(
      "Every 'no' has a reason",
      { x: whyBox.x - 260, y: whyBox.y + whyBox.height / 2 + 40 },
      whyBox,
    );
    await tour.quiet();

    // 4. Rain off, then on again.
    const rain = page.getByRole("switch", { name: "Rain on Corridor A" });
    await tour.showCursor();
    await tour.click(rain);
    await page.waitForFunction(
      () => document.querySelector('[role="switch"]')?.getAttribute("aria-checked") === "false",
    );
    expectNumber("blocked trips with rain off", await chipCount(blocked), 1);
    await tour.say(
      "Rain off: only 1 trip blocked",
      { x: blockedBox.x - 150, y: blockedBox.y + 130 },
      blockedBox,
      -1,
    );
    await tour.quiet();
    await tour.click(rain, 400);
    await page.waitForFunction(
      () => document.querySelector('[role="switch"]')?.getAttribute("aria-checked") === "true",
    );
    expectNumber("blocked trips with rain back on", await chipCount(blocked), 4);
    await tour.hold(500);

    // 5. Takeover suggestions and an Assign.
    const suggestions = panel.getByRole("region", { name: "Trucks that could take it" });
    const assign = suggestions.getByRole("button").first();
    await assign.scrollIntoViewIfNeeded();
    const suggestionsBox = await boxOf(suggestions.getByRole("heading"));
    await tour.say(
      "Trucks that could take over, best first",
      { x: suggestionsBox.x - 440, y: suggestionsBox.y - 60 },
      suggestionsBox,
      -1,
    );
    await tour.quiet();
    await tour.click(assign);
    const reassigned = panel.getByText("Reassigned", { exact: true });
    await reassigned.waitFor();
    expectNumber("blocked trips after the Assign", await chipCount(blocked), 3);
    const reassignedBox = await boxOf(reassigned);
    await tour.say(
      "Reassigned, and every rule re-checked",
      { x: reassignedBox.x - 470, y: reassignedBox.y + 160 },
      reassignedBox,
    );
    await tour.quiet();

    // 6. The network map: wait for the tiles before the caption.
    const quiet = mapQuiet(context, 800, 10_000);
    await tour.click(page.getByRole("button", { name: "Network", exact: true }));
    await page.locator(".maplibregl-canvas").waitFor();
    await page.getByText("Loading map…").waitFor({ state: "detached" });
    await quiet();
    // Corridor A's route badge sits on the road, in the middle of the radar rain.
    const radar = await boxOf(page.locator(".maplibregl-marker", { hasText: /^A · / }));
    await page.evaluate(() => window.tour.cursorTo(-40, -40, 0));
    await tour.say(
      "Real roads, rain shown like radar",
      { x: radar.x + 470, y: radar.y + 110 },
      radar,
    );
    await tour.hold(400);

    // 7. The end card.
    await page.evaluate(() => window.tour.endCard("Fleet Preflight", "fleet-preflight.vercel.app"));
    await tour.hold(800);
    tour.mark("End card");
    await tour.hold(2200);
    const ended = now();

    if (pageErrors.length > 0) {
      throw new Error(`Page errors during the tour:\n${pageErrors.join("\n")}`);
    }
    const video = page.video();
    await context.close();
    if (video === null) {
      throw new Error("Playwright recorded no video");
    }
    return {
      video: await video.path(),
      // Playwright's video clock starts a moment after the page, so this can come out just below 0.
      startSeconds: Math.max(0, (started - created) / 1000),
      tourSeconds: (ended - started) / 1000,
    };
  } finally {
    await browser.close();
  }
}

function ffmpeg(args: readonly string[]): void {
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], {
    stdio: "inherit",
  });
}

/** Makes the GIF from the trimmed MP4. */
function makeGif(mp4: string, tmp: string): { fps: number; width: number; bytes: number } {
  for (const { fps, width } of GIF_SETTINGS) {
    const gif = join(tmp, `tour-${fps}-${width}.gif`);
    ffmpeg([
      "-i",
      mp4,
      "-filter_complex",
      // Video compression noise makes frames that look the same differ a little, and a GIF stores
      // each changed pixel again. A light denoise (hqdn3d) removes most of it, keeping text sharp.
      // mpdecimate then drops frames that barely differ from the last; the GIF holds the previous
      // frame instead, so a held caption costs almost nothing. `max` is how many frames in a row
      // it may drop, so fps / 2 - 1 keeps one frame in every half second and the end card keeps its
      // full length.
      `fps=${fps},hqdn3d=2:2:3:3,mpdecimate=max=${Math.round(fps / 2) - 1},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
      "-fps_mode",
      "vfr",
      "-loop",
      "0",
      gif,
    ]);
    const bytes = statSync(gif).size;
    console.log(`GIF at ${fps} fps, ${width} px: ${megabytes(bytes)}`);
    if (bytes <= MAX_BYTES) {
      copyFileSync(gif, gifPath);
      return { fps, width, bytes };
    }
  }
  throw new Error(
    `The GIF is over ${megabytes(MAX_BYTES)} at every setting tried; shorten the tour`,
  );
}

async function main(): Promise<void> {
  if (!hasFfmpeg()) {
    console.error(
      "ffmpeg is needed to make the GIF and wasn't found.\n" +
        "  macOS:          brew install ffmpeg\n" +
        "  Debian/Ubuntu:  sudo apt install ffmpeg\n" +
        "Then run `pnpm tour` again.",
    );
    process.exit(1);
  }

  // A server left on the port (say, by an earlier run) would be recorded instead of this build.
  if (await answers(ORIGIN)) {
    console.error(`Something already answers at ${ORIGIN}. Stop it, then run \`pnpm tour\` again.`);
    process.exit(1);
  }
  execFileSync("pnpm", ["exec", "vite", "build"], { cwd: web, stdio: "inherit" });
  const server = spawn(
    "pnpm",
    ["exec", "vite", "preview", "--port", String(PORT), "--strictPort"],
    {
      cwd: web,
      stdio: "ignore",
      detached: true,
    },
  );
  let exit: string | undefined;
  server.on("exit", (code, signal) => {
    exit = signal ?? `code ${code}`;
  });
  // The server runs in its own process group, so it is stopped by group: on the way out, and on
  // Ctrl-C or a kill, when `finally` doesn't run.
  const stopServer = () => {
    if (server.pid !== undefined && exit === undefined) {
      try {
        process.kill(-server.pid);
      } catch {
        // Already gone.
      }
    }
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.once(signal, () => {
      stopServer();
      process.exit(128 + (signal === "SIGINT" ? 2 : signal === "SIGTERM" ? 15 : 1));
    });
  }
  try {
    await waitForServer(ORIGIN, 30_000, () => exit);
    rmSync(output, { recursive: true, force: true });
    const tmp = join(output, "work");
    mkdirSync(tmp, { recursive: true });

    const { video, startSeconds, tourSeconds } = await record(tmp);
    console.log(
      `Tour length: ${tourSeconds.toFixed(1)} s (video trimmed at ${startSeconds.toFixed(2)} s)`,
    );
    if (tourSeconds > TARGET_SECONDS) {
      throw new Error(
        `The tour ran ${tourSeconds.toFixed(1)} s, over ${TARGET_SECONDS} s. docs/images/tour.gif is ` +
          "unchanged. Shorten READ_MS (never under 2000) and run it again.",
      );
    }

    const mp4 = join(output, "tour.mp4");
    ffmpeg([
      "-ss",
      startSeconds.toFixed(2),
      "-i",
      video,
      "-c:v",
      "libx264",
      "-crf",
      "20",
      "-preset",
      "slow",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      mp4,
    ]);
    const { fps, width, bytes } = makeGif(mp4, tmp);
    console.log(
      `Wrote docs/images/tour.gif (${fps} fps, ${width} px, ${megabytes(bytes)})` +
        ` and apps/web/tour-output/tour.mp4`,
    );
  } finally {
    stopServer();
  }
}

await main();
