import { expect, test } from "@playwright/test";
import { ADMIN, login, STAFF } from "./helpers";

// Kör mot seed-datan (`npx supabase db reset`), som inte har någon försäljning.
const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_KEY =
  process.env.E2E_SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

async function rpc(name: string, body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  return res.json();
}

test("personal kommer inte åt översikten och ser ingen länk", async ({ page }) => {
  await login(page, STAFF, "/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/no-access/);
  await expect(page.getByRole("link", { name: "Översikt" })).toHaveCount(0);
});

test("ägaren landar på översikten och ser prislistan mot målet", async ({ page }) => {
  await login(page, ADMIN);
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  await expect(page.getByRole("heading", { level: 1, name: "Översikt" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prislistan mot målet" })).toBeVisible();
  // Cava: inköp 110 kr → 110 / 0,27 × 1,25 = 509,26 → 510 kr för 73 %.
  const cava = page.locator("#prislista tr").filter({ hasText: "Cava Brut Nature" });
  await expect(cava).toContainText("510 kr");

  await page.getByRole("link", { name: "Förra månaden" }).click();
  await expect(page).toHaveURL(/period=last_month/);
  await expect(page.getByRole("link", { name: "Förra månaden" })).toHaveAttribute("aria-current", "page");
});

test("en försäljning från kassan syns direkt", async ({ page }) => {
  await login(page, ADMIN, "/admin/dashboard?period=this_week");
  await expect(page.getByText("● Live")).toBeVisible({ timeout: 15_000 });
  const revenue = page.locator("p", { hasText: /^Intäkt$/ }).locator("xpath=following-sibling::p[1]");
  const before = (await revenue.textContent()) ?? "";

  const wines = await fetch(`${SUPABASE_URL}/rest/v1/wines?pos_sku=eq.V002&select=id`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  }).then((r) => r.json());
  await rpc("record_glass_sale", { p_wine_id: wines[0].id, p_quantity_cl: 15, p_external_ref: `e2e-dash-${Date.now()}`, p_unit_price: 120 });

  // 120 kr inkl. moms = 96 kr exkl. moms mer i intäkt.
  await expect(revenue).not.toHaveText(before, { timeout: 15_000 });
  expect(before).not.toBe("");
  await expect(page.getByText("Ingen försäljning i perioden")).toHaveCount(0);
});
