import { expect, test } from "./fixtures";
import { blockedWithSuggestion } from "./night";

const { missionId, originalTruckId, truckId } = blockedWithSuggestion();

test("desktop: assigning the first suggested truck reassigns the mission", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Why panel is desktop only");
  await page.goto("/");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.locator(`main table [data-mission="${missionId}"]`).click();

  const panel = page.getByRole("complementary", { name: missionId });
  await expect(panel.getByText("Blocked", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: `Assign ${truckId} to ${missionId}` }).click();

  await expect(panel.getByText("Reassigned", { exact: true })).toBeVisible();
  await expect(panel.getByText(`Reassigned from ${originalTruckId}`)).toBeVisible();
  await expect(panel.getByRole("heading", { name: missionId })).toBeFocused();
  await expect(
    page.locator("main table tr", { has: page.locator(`[data-mission="${missionId}"]`) }),
  ).toContainText(truckId);
});

test("phone: assigning from the card moves it to Reassigned and keeps focus", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "The cards are phone only");
  await page.goto("/");
  const card = page.locator(`[data-mission="${missionId}"]`);
  const blocked = page.getByRole("region", { name: /^Blocked/ });
  const reassigned = page.getByRole("region", { name: /^Reassigned/ });

  await expect(blocked.locator(`[data-mission="${missionId}"]`)).toBeVisible();
  if ((await card.getAttribute("aria-expanded")) !== "true") {
    await card.tap();
  }
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: `Assign ${truckId} to ${missionId}` }).tap();

  await expect(reassigned.locator(`[data-mission="${missionId}"]`)).toBeVisible();
  await expect(blocked.locator(`[data-mission="${missionId}"]`)).toHaveCount(0);
  await expect(card).toBeFocused();
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(`Reassigned from ${originalTruckId}`)).toBeVisible();
});

// M-101 ran 18:00-20:00; the board is seen at 20:40.
const finished = "M-101";

test("desktop: a finished mission says so and has no Assign button", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Why panel is desktop only");
  await page.goto("/");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.locator(`main table [data-mission="${finished}"]`).click();

  const panel = page.getByRole("complementary", { name: finished });
  await expect(
    panel.getByText("Finished at 20:00 as planned, so it can't be moved."),
  ).toBeVisible();
  await expect(panel.getByText("Nothing stops this mission")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /^Assign / })).toHaveCount(0);
});

test("phone: a finished mission's card says so and has no Assign button", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "The cards are phone only");
  await page.goto("/");
  await page.getByRole("button", { name: /ready missions? · Show$/ }).tap();
  const card = page.locator(`[data-mission="${finished}"]`);
  await card.tap();
  await expect(card).toHaveAttribute("aria-expanded", "true");

  await expect(page.getByText("Finished at 20:00 as planned, so it can't be moved.")).toBeVisible();
  await expect(page.getByText("Nothing stops this mission")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Assign / })).toHaveCount(0);
});
