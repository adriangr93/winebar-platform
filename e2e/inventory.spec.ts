import { expect, test, type Locator, type Page } from "@playwright/test";
import { ADMIN, login, STAFF } from "./helpers";

// Kör mot seed-datan (`npx supabase db reset`). Använder viner som menytesterna inte tittar på.
const PINOT = "Skalmacererat Pinot Grigio";
const RIESLING = "Alkoholfri Riesling";
const CAVA = "Cava Brut Nature";

function card(page: Page, name: string): Locator {
  return page.getByRole("list", { name: "Lagersaldo" }).getByRole("listitem").filter({ hasText: name });
}

async function bottles(c: Locator): Promise<number> {
  const text = await c.getByLabel("Saldo").innerText();
  return Number(text.match(/^(\d+) fl/)?.[1]);
}

test("personal gör inleverans, svinn och provning men ser inga kronor", async ({ page }) => {
  await login(page, STAFF, "/admin/inventory");
  await expect(page).toHaveURL(/\/admin\/inventory/);
  await expect(page.getByText("Lagervärde")).toHaveCount(0);

  const c = card(page, PINOT);
  const start = await bottles(c);

  await c.getByRole("button", { name: "Inleverans" }).click();
  await c.getByLabel("Flaskor").fill("6");
  await c.getByRole("button", { name: "Spara inleverans" }).click();
  await expect(c.getByRole("status")).toHaveText("Inleverans sparad.");
  await expect(c.getByLabel("Saldo")).toHaveText(`${start + 6} fl`);

  // Svinn kräver orsak.
  await c.getByRole("button", { name: "Svinn" }).click();
  await c.getByRole("button", { name: "En förseglad flaska" }).click();
  await c.getByRole("button", { name: "Spara svinn" }).click();
  await expect(c.getByRole("alert")).toHaveText("Välj en orsak.");
  await c.getByRole("radio", { name: "Korkat" }).click();
  await c.getByRole("button", { name: "Spara svinn" }).click();
  await expect(c.getByRole("status")).toHaveText("Svinn sparad.");
  await expect(c.getByLabel("Saldo")).toHaveText(`${start + 5} fl`);

  // Provglas ur en ny flaska ger öppnat minus 7,5 cl (rättas vid inventering eller när flaskan räknas).
  await c.getByRole("button", { name: "Provning" }).click();
  await c.getByRole("button", { name: "Provglas 7,5 cl" }).click();
  await c.getByRole("button", { name: "Spara provning" }).click();
  await expect(c.getByRole("status")).toHaveText("Provning sparad.");
  await expect(c.getByLabel("Saldo")).toHaveText(`${start + 5} fl − 7,5 cl`);

  // Historiken visar rörelserna med orsak.
  await c.getByRole("link", { name: PINOT }).click();
  const hist = page.getByRole("list", { name: "Historik" });
  await expect(hist.getByText("Korkat")).toBeVisible();
  await expect(hist.getByText("Inleverans")).toBeVisible();
  await expect(hist.getByText("−7,5 cl")).toBeVisible();
});

test("justering under noll förseglade flaskor ger ett begripligt fel", async ({ page }) => {
  await login(page, STAFF, "/admin/inventory");
  const c = card(page, RIESLING);
  const start = await bottles(c);
  await c.getByRole("button", { name: "Justera" }).click();
  await c.getByLabel("Flaskor").fill(String(start + 1));
  await c.getByLabel("Orsak (krävs)").fill("test");
  await c.getByRole("button", { name: "Spara justera" }).click();
  await expect(c.getByRole("alert")).toContainText("inte så många förseglade flaskor");
  // Fälten ligger kvar efter ett fel.
  await expect(c.getByLabel("Orsak (krävs)")).toHaveValue("test");
  await expect(c.getByLabel("Saldo")).toHaveText(`${start} fl`);
});

test("leverans med flera viner sparas på en gång", async ({ page }) => {
  await login(page, STAFF, "/admin/inventory/inleverans");
  await page.getByLabel(`Flaskor ${RIESLING}`).fill("12");
  await page.getByLabel(`Flaskor ${CAVA}`).fill("6");
  await page.getByLabel("Notering (leverantör, följesedel)").fill("Följesedel E2E");
  await page.getByRole("button", { name: "Spara leveransen" }).click();
  await expect(page.getByRole("status")).toHaveText("Leveransen sparad: 18 flaskor av 2 viner.");
  await expect(page.getByLabel(`Flaskor ${RIESLING}`)).toHaveValue("");
});

test("inventering sparar utkast, skickar bara ifyllda viner och ägaren ser kronor", async ({ page }) => {
  await login(page, STAFF, "/admin/inventory/count");
  await page.getByLabel(`Förseglade flaskor ${CAVA}`).fill("10");
  await page.getByRole("button", { name: `½ flaska ${CAVA}` }).click();
  await expect(page.getByText("1 av")).toBeVisible();

  // Utkastet ligger kvar efter omladdning.
  await page.reload();
  await expect(page.getByLabel(`Förseglade flaskor ${CAVA}`)).toHaveValue("10");
  await expect(page.getByRole("button", { name: `½ flaska ${CAVA}` })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Tidigare inventeringar" })).toHaveCount(0);

  await page.getByRole("button", { name: "Skicka inventering (1)" }).click();
  const result = page.getByRole("region", { name: "Resultat" });
  await expect(result).toContainText("Inventeringen är sparad: 1 viner.");
  await expect(result).toContainText(CAVA);

  await page.goto("/admin/inventory");
  await expect(card(page, CAVA).getByLabel("Saldo")).toHaveText("10 fl + 37,5 cl");

  // Ägaren ser avvikelsen i kronor och lagervärdet.
  await page.getByRole("button", { name: "Logga ut" }).click();
  await login(page, ADMIN, "/admin/inventory/count");
  await expect(page.getByRole("heading", { name: "Tidigare inventeringar" })).toBeVisible();
  await expect(page.getByRole("link", { name: CAVA })).toBeVisible();
  await page.goto("/admin/inventory");
  await expect(page.getByText("Lagervärde exkl. moms")).toBeVisible();
});
