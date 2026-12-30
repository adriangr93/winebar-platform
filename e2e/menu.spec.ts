import { expect, test } from "@playwright/test";

test("menyn visar seed-vinerna och filtret Rött fungerar", async ({ page }) => {
  await page.goto("/menu");
  await expect(page.getByText("Grüner Veltliner").first()).toBeVisible();
  await expect(page.getByText("Beaujolais Villages").first()).toBeVisible();

  await page.getByRole("group", { name: "Filtrera på stil" }).getByRole("button", { name: "Rött" }).click();
  await expect(page.getByText("Beaujolais Villages").first()).toBeVisible();
  await expect(page.getByText("Grüner Veltliner")).toHaveCount(0);
});

test("guiden ger förslag", async ({ page }) => {
  await page.goto("/menu/guide");
  await page.getByRole("button", { name: /^Rött/ }).click();
  await page.getByRole("button", { name: /^Lätt och friskt/ }).click();
  await page.getByRole("button", { name: /^Torrt/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Beaujolais Villages" })).toBeVisible();
});
