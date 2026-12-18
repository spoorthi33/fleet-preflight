import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { THEME_KEY } from "../src/theme";
import { expect, test } from "./fixtures";
import { blockedWithSuggestion } from "./night";

/** Moderate and worse fail the check. "minor" is reported by axe but doesn't fail it. */
const FAILING = new Set(["moderate", "serious", "critical"]);

const { missionId, from, to, time, truckId } = blockedWithSuggestion();

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const failing = results.violations
    .filter((violation) => FAILING.has(violation.impact ?? ""))
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      help: violation.help,
      targets: violation.nodes.map((node) => node.target.join(" ")),
    }));
  expect(failing).toEqual([]);
}

/** Opens the blocked mission so its reasons, suggestions and Assign buttons are on screen. */
async function openMission(page: Page, view: string, phone: boolean) {
  if (!phone) {
    const target =
      view === "Timeline"
        ? page.getByRole("button", { name: new RegExp(`^${missionId} `) })
        : view === "List"
          ? page.locator(`main table [data-mission="${missionId}"]`)
          : page.getByRole("table").getByRole("button", { name: new RegExp(`^${missionId} `) });
    await target.click();
    await expect(page.getByRole("complementary", { name: missionId })).toBeVisible();
  } else {
    // On the phone a mission opens as its card in List, also when picked in Network.
    const card = page.locator(`main li [data-mission="${missionId}"]`);
    if (view === "Network") {
      await page
        .getByRole("table")
        .getByRole("button", { name: new RegExp(`^${missionId} `) })
        .tap();
    } else if ((await card.getAttribute("aria-expanded")) !== "true") {
      await card.tap();
    }
    await expect(card).toHaveAttribute("aria-expanded", "true");
  }
  await expect(
    page.getByRole("button", { name: `Assign ${truckId} to ${missionId}` }),
  ).toBeVisible();
}

for (const theme of ["light", "dark"] as const) {
  for (const view of ["Timeline", "List", "Network"] as const) {
    test.describe(`${view}, ${theme}`, () => {
      // The system asks for the other theme, so a pass shows the saved choice won.
      test.use({ colorScheme: theme === "light" ? "dark" : "light" });

      test.beforeEach(async ({ page, baseURL }, testInfo) => {
        test.skip(
          view === "Timeline" && testInfo.project.name === "phone",
          "No timeline below 1024 px",
        );
        const origin = new URL(baseURL ?? "").origin;
        await page.addInitScript(
          ({ key, value, appOrigin }) => {
            if (location.origin === appOrigin) {
              localStorage.setItem(key, value);
            }
          },
          { key: THEME_KEY, value: theme, appOrigin: origin },
        );
        await page.goto("/");
        await expect(page.locator("html")).toHaveClass(
          theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/,
        );
        await page.getByRole("button", { name: view, exact: true }).click();
        await expect(page.getByRole("button", { name: view, exact: true })).toHaveAttribute(
          "aria-pressed",
          "true",
        );
      });

      test("as it loads", async ({ page }) => {
        await expectNoViolations(page);
      });

      test("with a mission open", async ({ page }, testInfo) => {
        await openMission(page, view, testInfo.project.name === "phone");
        await expectNoViolations(page);
      });
    });
  }
}

test("a timeline bar is named by its visible text, then its details", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "No timeline below 1024 px");
  await page.goto("/");
  const bar = page.getByRole("button", { name: new RegExp(`^${missionId} `) });
  // The arrow is drawn but read as "to". Then the time, which sighted users read off the axis, and
  // "in rain" or the reassignment, if any.
  await expect(bar).toHaveAccessibleName(
    new RegExp(`^${missionId} Blocked ${from} to ${to}, ${time}(, [^,]+)*$`),
  );
});
