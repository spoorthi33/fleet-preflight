import { expect, test } from "./fixtures";
import { firstSelected, lastReady } from "./night";

test("crossing 1024 px keeps focus on the same mission", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Starts wide and narrows the window");
  const missionId = firstSelected();
  await page.goto("/");
  await page.getByRole("button", { name: "List", exact: true }).click();
  const row = page.locator(`main table [data-mission="${missionId}"]`);
  await row.focus();
  await expect(row).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  const card = page.locator(`main li [data-mission="${missionId}"]`);
  await expect(card).toBeFocused();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(row).toBeFocused();
});

test("phone: a mission tapped in Network opens as its card in List", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "Below 1024 px only");
  const { missionId, truckId } = lastReady();
  await page.goto("/");

  const readyToggle = page.getByRole("button", { name: /ready missions? · Show$/ });
  await expect(readyToggle).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: "Network", exact: true }).tap();
  const truckRow = page.getByRole("row", { name: new RegExp(`^${truckId} `) });
  await truckRow.getByRole("button", { name: new RegExp(`^${missionId} `) }).tap();

  await expect(page.getByRole("button", { name: "List", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: /ready missions? · Hide$/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const card = page.locator(`main li [data-mission="${missionId}"]`);
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  // The card sits below the first screen, so it is in view only because the page scrolled to it.
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("the theme menu works from the keyboard", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: /^Theme: / });
  await button.focus();
  await expect(button).toHaveAccessibleName("Theme: System");

  await page.keyboard.press("ArrowDown");
  const menu = page.getByRole("menu", { name: "Theme" });
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("menuitemradio", { name: "System" })).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitemradio", { name: "Light" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitemradio", { name: "Dark" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(menu).toBeHidden();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(button).toHaveAccessibleName("Theme: Dark");
  await expect(button).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitemradio", { name: "Dark" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitemradio", { name: "Light" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
  // Escape chose nothing.
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("the corridors table takes focus only when it scrolls sideways", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Network", exact: true }).click();
  const box = page.getByRole("region", { name: /^Corridors and their lanes/ });
  const scrolls = await box.evaluate((element) => element.scrollWidth > element.clientWidth);
  // At 390 px the table is wider than the screen; at 1440 px it fits.
  expect(scrolls).toBe(testInfo.project.name === "phone");
  if (scrolls) {
    await expect(box).toHaveAttribute("tabindex", "0");
  } else {
    await expect(box).not.toHaveAttribute("tabindex");
    // Narrowing the window makes it scroll, and then it takes focus.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(box).toHaveAttribute("tabindex", "0");
  }
});
