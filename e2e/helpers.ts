import { expect, type Page } from "@playwright/test";

export const ADMIN = { email: "admin@vinbar.test", password: "admin-lokal-123" };
export const STAFF = { email: "personal@vinbar.test", password: "personal-lokal-123" };

export async function login(page: Page, who: { email: string; password: string }, next = "/admin") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("E-post").fill(who.email);
  await page.getByLabel("Lösenord").fill(who.password);
  await page.getByRole("button", { name: "Logga in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
