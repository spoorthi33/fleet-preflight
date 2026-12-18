import { test as base, expect } from "@playwright/test";

import { OPENING_KEY } from "../src/opening";

interface Options {
  /** Let the opening screen play. Off by default, so tests start on the board. */
  readonly opening: boolean;
}

interface Guards {
  readonly guards: void;
}

/**
 * Every test gets these guards:
 * - Nothing leaves the machine: requests to any other host are aborted. Same-origin `/_vercel/**`
 *   (Speed Insights in a production build) gets an empty 200, so no failed request is logged.
 * - Any page error or `console.error` fails the test.
 * - Unless `opening` is set, the opening counts as already seen in this tab.
 */
export const test = base.extend<Options & Guards>({
  opening: [false, { option: true }],
  guards: [
    async ({ context, baseURL, opening }, use) => {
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
        if (message.type() === "error") {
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
