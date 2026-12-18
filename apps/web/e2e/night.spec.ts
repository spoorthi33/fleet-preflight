import { summarySentence } from "../src/board/describe";
import { expect, test } from "./fixtures";
import { boardWithRain, countLines } from "./night";

test("the counts follow the rain switch", async ({ page }) => {
  // The demo night's story, stated once here; the rest of the expectations come from the data.
  const withRain = boardWithRain(true).counts;
  const withoutRain = boardWithRain(false).counts;
  expect(withRain).toEqual({ blocked: 4, "at-risk": 2, reassigned: 1, ready: 8 });
  expect(withoutRain).toEqual({ blocked: 1, "at-risk": 1, reassigned: 1, ready: 12 });

  await page.goto("/");
  const counts = page.getByRole("list", { name: "Missions by status" }).getByRole("listitem");
  const summary = page.getByRole("status");
  const rain = page.getByRole("switch", { name: "Rain forecast" });

  await expect(rain).toHaveAttribute("aria-checked", "true");
  await expect(counts).toHaveText(countLines(withRain));
  await expect(summary).toHaveText(summarySentence(withRain, 0));

  await rain.click();
  await expect(rain).toHaveAttribute("aria-checked", "false");
  await expect(counts).toHaveText(countLines(withoutRain));
  await expect(summary).toHaveText(summarySentence(withoutRain, 0));

  await rain.click();
  await expect(counts).toHaveText(countLines(withRain));
});

test("at 320px the top bar fits: no sideways scroll, theme button on screen", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "A phone width");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const rain = page.getByRole("switch", { name: "Rain forecast" });
  await expect(rain).toContainText("Rain");
  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(widths.scroll).toBe(widths.client);
  const theme = await page.locator("header button").last().boundingBox();
  expect((theme?.x ?? Infinity) + (theme?.width ?? 0)).toBeLessThanOrEqual(320);
});
