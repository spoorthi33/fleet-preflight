// What the tour and the stills share: serving a fresh build, and a browser context that shows the
// board as a first-time visitor sees it, in a chosen theme. Nothing here changes the app; the
// storage keys and the map service's address come from the app's own modules.

import { execFileSync, spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Browser, BrowserContext, BrowserContextOptions } from "@playwright/test";

import { INTRO_KEY } from "../src/intro.ts";
import { MAP_STYLES } from "../src/map/style.ts";
import { OPENING_KEY } from "../src/opening.ts";
import type { Theme } from "../src/theme.ts";
import { THEME_KEY } from "../src/theme.ts";

const PORT = 4174;
export const ORIGIN = `http://localhost:${PORT}`;
/** The map service: the only outside host a page may reach. */
export const MAP_ORIGIN = new URL(MAP_STYLES.light).origin;

export const web = join(dirname(fileURLToPath(import.meta.url)), "..");
export const root = join(web, "../..");

// Elapsed time for pacing, not domain time (the Temporal rule is for domain time), so
// performance.now(): monotonic, unlike Date.now().
export const now = () => performance.now();

/** Whether anything answers at `url`. */
async function answers(url: string): Promise<boolean> {
  try {
    await fetch(url);
    return true;
  } catch {
    return false;
  }
}

/** Whether `url` answers with a success: the app is up, not just the server. */
async function serves(url: string): Promise<boolean> {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

/** Waits for the server to serve the app; fails at once if it exits first (on a busy port, say). */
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
    // oxlint-disable-next-line no-await-in-loop -- polling one server, one try at a time
    if (await serves(url)) {
      return;
    }
    // oxlint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`vite preview didn't answer at ${url} within ${timeoutMs} ms`);
}

/**
 * Builds the app and serves it with `vite preview` on ORIGIN. Returns a function that stops the
 * server; Ctrl-C or a kill stops it too.
 */
export async function serveBuild(): Promise<() => void> {
  // A server left on the port (say, by an earlier run) would be recorded instead of this build.
  if (await answers(ORIGIN)) {
    console.error(`Something already answers at ${ORIGIN}. Stop it, then run the command again.`);
    process.exit(1);
  }
  execFileSync("pnpm", ["exec", "vite", "build"], { cwd: web, stdio: "inherit" });
  const server = spawn(
    "pnpm",
    ["exec", "vite", "preview", "--port", String(PORT), "--strictPort"],
    { cwd: web, stdio: "ignore", detached: true },
  );
  let exit: string | undefined;
  server.on("exit", (code, signal) => {
    exit = signal ?? `code ${code}`;
  });
  // The server runs in its own process group, so it is stopped by group: on the way out, and on
  // Ctrl-C or a kill, when the caller's `finally` doesn't run.
  const stop = () => {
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
      stop();
      process.exit(128 + (signal === "SIGINT" ? 2 : signal === "SIGTERM" ? 15 : 1));
    });
  }
  try {
    await waitForServer(ORIGIN, 30_000, () => exit);
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

interface BoardContextOptions {
  readonly theme: Theme;
  /** Let the opening screen play; otherwise it counts as already seen in this tab. */
  readonly opening: boolean;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly phone?: boolean;
  readonly reducedMotion: "reduce" | "no-preference";
  readonly recordVideo?: BrowserContextOptions["recordVideo"];
}

/**
 * A fresh context on the board: the chosen theme stored, the intro note closed, and the opening
 * skipped unless asked for. Only the app and the map service are reached: Speed Insights is
 * answered with nothing, and any other host is aborted.
 */
export async function boardContext(
  browser: Browser,
  options: BoardContextOptions,
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: options.viewport,
    deviceScaleFactor: 1,
    colorScheme: options.theme,
    reducedMotion: options.reducedMotion,
    ...(options.phone === true ? { isMobile: true, hasTouch: true } : {}),
    ...(options.recordVideo === undefined ? {} : { recordVideo: options.recordVideo }),
  });
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN && url.pathname.startsWith("/_vercel/")) {
      await route.fulfill({ status: 200, contentType: "text/javascript", body: "" });
    } else if (url.origin === ORIGIN || url.origin === MAP_ORIGIN) {
      await route.fallback();
    } else {
      await route.abort("blockedbyclient");
    }
  });
  await context.addInitScript(
    (args) => {
      // Init scripts also run in about:blank, where storage throws.
      if (location.origin !== args.origin) {
        return;
      }
      localStorage.setItem(args.themeKey, args.theme);
      localStorage.setItem(args.introKey, "closed");
      if (!args.opening) {
        sessionStorage.setItem(args.openingKey, "seen");
      }
    },
    {
      origin: ORIGIN,
      theme: options.theme,
      opening: options.opening,
      themeKey: THEME_KEY,
      introKey: INTRO_KEY,
      openingKey: OPENING_KEY,
    },
  );
  return context;
}

/** Stops with a message, for a command-line mistake. */
function usage(message: string): never {
  console.error(message);
  process.exit(1);
}

/**
 * The theme from `--theme light`, `--theme dark` or `--theme=…`, or the default. Any other argument
 * stops the command, so a typo can't quietly make the wrong images.
 */
export function themeArgument(args: readonly string[], fallback: Theme): Theme {
  let theme: Theme | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    let value: string | undefined;
    if (arg === "--theme") {
      index += 1;
      value = args[index];
    } else if (arg.startsWith("--theme=")) {
      value = arg.slice("--theme=".length);
    } else {
      usage(`Unknown argument ${arg}. The only option is --theme light|dark.`);
    }
    if (value !== "light" && value !== "dark") {
      usage(`--theme takes light or dark, not ${value === undefined ? "nothing" : value}.`);
    }
    if (theme !== undefined && theme !== value) {
      usage("--theme is given twice.");
    }
    theme = value;
  }
  return theme ?? fallback;
}

/** Stops if a command that takes no options gets any. */
export function noArguments(args: readonly string[], command: string): void {
  if (args.length > 0) {
    usage(`${command} takes no options (got ${args.join(" ")}).`);
  }
}
