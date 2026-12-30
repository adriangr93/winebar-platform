import { expect, test, type Page } from "@playwright/test";
import { login, STAFF } from "./helpers";

// Kör mot en nyss återställd databas (`npx supabase db reset`).
// En tisdag minst en vecka fram (öppet tisdag–lördag).
function nextTuesday(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7 + ((2 - (d.getUTCDay() || 7) + 7) % 7));
  return d.toISOString().slice(0, 10);
}
const DATE = nextTuesday();

async function guestBooks(page: Page, name: string, time: string) {
  await page.goto(`/book?date=${DATE}&party=2`);
  await page.getByRole("list", { name: "Tider" }).getByRole("link", { name: new RegExp(`^${time}`) }).click();
  await page.getByLabel("Namn").fill(name);
  await page.getByLabel("E-post").fill(`${name.toLowerCase().replace(/\W/g, "")}@example.se`);
  await page.getByLabel("Telefon").fill(`070-${Date.now()}`);
  await page.waitForTimeout(3_200); // spamskyddet kräver minst 3 sekunder
  await page.getByRole("button", { name: "Boka bordet" }).click();
  await expect(page).toHaveURL(/\/book\/klar\?t=/);
}

test("gäst bokar en ledig tid och ser bekräftelsen", async ({ page }) => {
  await guestBooks(page, `Gäst${Date.now()}`, "19:00");
  await expect(page.getByRole("heading", { name: "Ditt bord är bokat" })).toBeVisible();
  await expect(page.getByText("kl. 19:00")).toBeVisible();
});

test("avbokningslänken avbokar inte förrän knappen trycks", async ({ page }) => {
  await guestBooks(page, `Avbokare${Date.now()}`, "17:00");
  const href = await page.getByRole("link", { name: "Avboka" }).getAttribute("href");
  await page.goto(href!);
  await page.reload(); // som när ett mejlprogram förhandsladdar länken
  await expect(page.getByText("Bekräftad")).toBeVisible();
  await page.getByRole("button", { name: "Ja, avboka bordet" }).click();
  await expect(page.getByRole("status")).toContainText("avbokad");
  await page.reload();
  await expect(page.getByText("Bokningen är avbokad.")).toBeVisible();
});

test("dolt fält ifyllt ger ingen bokning", async ({ page }) => {
  await page.goto(`/book?date=${DATE}&party=2&time=18:00`);
  await page.getByLabel("Namn").fill("Robot");
  await page.getByLabel("E-post").fill("robot@example.se");
  await page.getByLabel("Telefon").fill("1");
  await page.locator("#website").fill("http://spam.example", { force: true });
  await page.waitForTimeout(3_200);
  await page.getByRole("button", { name: "Boka bordet" }).click();
  await expect(page.getByText("Det gick för snabbt")).toBeVisible();
  await expect(page).not.toHaveURL(/klar/);
});

test("personal lägger in telefonbokningar, sätter till bords och kan inte flytta till upptaget bord", async ({ page }) => {
  const a = `Tel A ${Date.now()}`;
  const b = `Tel B ${Date.now()}`;
  await login(page, STAFF, "/admin");
  await expect(page).toHaveURL(/\/admin\/bookings/);
  await page.goto(`/admin/bookings?date=${DATE}`);

  await page.getByText("Ny bokning eller walk-in").click(); // formuläret är öppet tills sidan laddas om
  for (const [name, table] of [[a, "B7"], [b, "B8"]] as const) {
    await page.getByLabel("Tid").fill("20:00");
    await page.getByLabel("Antal").fill("4");
    await page.getByLabel("Namn").fill(name);
    await page.getByLabel("Bord", { exact: true }).selectOption({ label: `${table} (4 pl)` });
    await page.getByRole("button", { name: "Spara bokning" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: name })).toBeVisible();
  }

  const rowA = page.getByRole("listitem").filter({ hasText: a });
  await rowA.getByLabel("Flytta till bord").selectOption({ label: "B8 (4 pl)" });
  await rowA.getByRole("button", { name: "Flytta" }).click();
  await expect(rowA.getByRole("alert")).toHaveText("Bordet är upptaget då. Välj ett annat bord.");

  await rowA.getByRole("button", { name: "Till bords" }).click();
  await expect(rowA.getByText("Till bords", { exact: true }).last()).toBeVisible();
  await expect(rowA.getByRole("button", { name: "Ångra" })).toBeVisible();
});

test("personal sätter en walk-in till bords i kväll", async ({ page }) => {
  await login(page, STAFF, "/admin/bookings");
  await page.getByText("Ny bokning eller walk-in").click();
  await page.getByLabel("Walk-in: sätt till bords nu").check();
  await page.getByLabel("Antal").fill("2");
  await page.getByLabel("Bord", { exact: true }).selectOption({ label: "Bar (3 pl)" });
  await page.getByRole("button", { name: "Sätt till bords" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Walk-in" }).filter({ hasText: "Bar" }).first()).toContainText("Till bords");
});

test("ett fel i formuläret tömmer inte det gästen skrivit", async ({ page }) => {
  await page.goto(`/book?date=${DATE}&party=2&time=18:30`);
  await page.getByLabel("Namn").fill("Behåll Mig");
  await page.getByLabel("E-post").fill("inte-en-adress");
  await page.getByLabel("Telefon").fill("070-111");
  await page.getByLabel("Önskemål (valfritt)").fill("Fönsterbord");
  await page.waitForTimeout(3_200);
  await page.getByRole("button", { name: "Boka bordet" }).click();
  await expect(page.getByText("Fyll i en giltig e-postadress")).toBeVisible();
  await expect(page.getByLabel("Namn")).toHaveValue("Behåll Mig");
  await expect(page.getByLabel("Telefon")).toHaveValue("070-111");
  await expect(page.getByLabel("Önskemål (valfritt)")).toHaveValue("Fönsterbord");
});
