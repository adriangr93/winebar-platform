import { expect, test } from "@playwright/test";
import { ADMIN, login, STAFF } from "./helpers";

test("ej inloggad skickas till /login", async ({ page }) => {
  await page.goto("/admin/wines");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fwines/);
});

test("personal nekas vinregistret", async ({ page }) => {
  await login(page, STAFF, "/admin/wines");
  await expect(page).toHaveURL(/\/admin\/no-access/);
  await expect(page.getByRole("heading", { name: "Du har inte åtkomst" })).toBeVisible();
});

test("admin skapar ett vin som syns i menyn", async ({ page }) => {
  const sku = `E2E${Date.now()}`;
  const name = `Testvin ${sku}`;
  await login(page, ADMIN, "/admin/wines/new");
  await expect(page).toHaveURL(/\/admin\/wines\/new/);
  await page.getByLabel("Namn").fill(name);
  await page.getByLabel("Artikelnummer i kassan").fill(sku);
  await page.getByLabel("Stil").selectOption("red");
  await page.getByLabel("Flaskpris inkl. moms").fill("495");
  await page.getByLabel("Glaspris inkl. moms (15 cl)").fill("115");
  await page.getByLabel("Inköpspris exkl. moms").fill("90");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page).toHaveURL(/\/admin\/wines(\?|$)/);
  // På mobil visas vinregistret som kort, inte som en bred tabell.
  await expect(page.getByRole("list", { name: "Viner" }).getByText(name)).toBeVisible();
  await expect(page.getByRole("table")).toBeHidden();

  await page.goto("/menu");
  await expect(page.getByText(name)).toBeVisible();
});

test("CSV-import med en ny och en uppdaterad rad", async ({ page }) => {
  const sku = `IMP${Date.now()}`;
  await login(page, ADMIN, "/admin/wines/import");
  await expect(page).toHaveURL(/\/admin\/wines\/import/);
  const csv = [
    "Artikelnummer;Namn;Stil;Pris flaska;Glaspris;Antal flaskor",
    `${sku};Importerad Rosé;Rosé;480;110;6`,
    `V002;;;;125;`,
  ].join("\n");
  await page.getByLabel(/Välj fil/).setInputFiles({ name: "lista.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("1 nya · 1 uppdateras · 0 med fel")).toBeVisible();
  await page.getByRole("button", { name: "Spara 2 viner" }).click();
  await expect(page.getByRole("status")).toContainText("1 nya och 1 uppdaterade");

  await page.goto("/menu");
  await expect(page.getByText("Importerad Rosé").first()).toBeVisible();
});

test("antal flaskor finns kvar efter ett valideringsfel", async ({ page }) => {
  const sku = `STK${Date.now()}`;
  const name = `Lagervin ${sku}`;
  await login(page, ADMIN, "/admin/wines/new");
  await page.getByLabel("Namn").fill(name);
  await page.getByLabel("Artikelnummer i kassan").fill(sku);
  await page.getByLabel("Stil").selectOption("white");
  await page.getByLabel("Antal flaskor i lager").fill("12");
  await page.getByRole("button", { name: "Spara" }).click(); // flaskpris saknas
  await expect(page.getByLabel("Antal flaskor i lager")).toHaveValue("12");
  await page.getByLabel("Flaskpris inkl. moms").fill("450");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page).toHaveURL(/\/admin\/wines(\?|$)/);
  await expect(page.getByRole("list", { name: "Viner" }).getByRole("listitem").filter({ hasText: name })).toContainText("12 fl");
});
