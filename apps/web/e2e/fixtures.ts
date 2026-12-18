import { test as base, expect } from "@playwright/test";

import { OPENING_KEY } from "../src/opening";
import {
  fulfillStyle,
  isBlockedMapRequest,
  isStyleRequest,
  MAP_ORIGIN,
  stubStyle,
} from "./map-service";

interface Options {
  /** Let the opening screen play. Off by default, so tests start on the board. */
  readonly opening: boolean;
  /**
   * "stub" (default): the map service's style URLs get a tiny stub style, so the real map draws
   * without the network. "blocked": the fixture leaves the service out, so its requests are
   * aborted unless the test routes them, and the console lines for those aborts are expected.
   */
  readonly mapService: "stub" | "blocked";
}

interface Guards {
  readonly guards: void;
}

/**
 * Every test gets these guards:
 * - Nothing leaves the machine: requests to any other host are aborted. Same-origin `/_vercel/**`
 *   (Speed Insights in a production build) gets an empty 200, so no failed request is logged.
 * - Any page error or `console.error` fails the test.
 * - The map service gets a stub style unless `mapService` is "blocked" (see map-service.ts).
 * - Unless `opening` is set, the opening counts as already seen in this tab.
 */
export const test = base.extend<Options & Guards>({
  opening: [false, { option: true }],
  mapService: ["stub", { option: true }],
  guards: [
    async ({ context, baseURL, opening, mapService }, use) => {
      const origin = new URL(baseURL ?? "").origin;
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) {
          await route.abort("blockedbyclient");
        } else if (url.pathname.startsWith("/_vercel/")) {
          await route.fulfill({ status: 200, contentType: "text/javascript", body: "" });
        } else {
          await route.fallback();
        }
      });
      if (mapService === "stub") {
        // Registered after the catch-all, so it runs first; anything else falls back to the abort.
        await context.route(`${MAP_ORIGIN}/**`, async (route) => {
          if (isStyleRequest(new URL(route.request().url()))) {
            await fulfillStyle(route, stubStyle());
          } else {
            await route.fallback();
          }
        });
      }
      if (!opening) {
        // Init scripts also run in about:blank, where sessionStorage throws.
        await context.addInitScript(
          ({ key, appOrigin }) => {
            if (location.origin === appOrigin) {
              sessionStorage.setItem(key, "seen");
            }
          },
          { key: OPENING_KEY, appOrigin: origin },
        );
      }
      const errors: string[] = [];
      context.on("weberror", (error) => errors.push(`page error: ${error.error().message}`));
      context.on("console", (message) => {
        if (
          message.type() === "error" &&
          !(mapService === "blocked" && isBlockedMapRequest(message))
        ) {
          errors.push(`console.error: ${message.text()}`);
        }
      });
      await use();
      expect(errors, "page errors and console errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
