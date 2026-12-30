import { z } from "zod";
import { parseNumber } from "./numbers";

// TG = (pris exkl. moms − inköpspris) / pris exkl. moms. För glas räknas inköpspriset om
// till glasets andel av flaskan (servedCl / bottleCl). Samma formel som v_wine_margins.
export function grossMargin(priceIncVat: number | null, costExVat: number | null, vatRate: number, servedCl?: number, bottleCl?: number): number | null {
  if (priceIncVat == null || costExVat == null || priceIncVat <= 0) return null;
  const ex = priceIncVat / (1 + vatRate);
  const cost = servedCl && bottleCl ? (costExVat * servedCl) / bottleCl : costExVat;
  return (ex - cost) / ex;
}

const STYLES = ["red", "white", "sparkling", "orange", "rose", "sweet", "non_alcoholic"] as const;

const optText = z.string().trim().transform((s) => (s === "" ? null : s));
const num = (msg: string) => z.unknown().transform((v, ctx) => {
  const n = parseNumber(v);
  if (n == null) return null;
  if (Number.isNaN(n) || n < 0) { ctx.addIssue({ code: "custom", message: msg }); return z.NEVER; }
  return n;
});
const taste = z.unknown().transform((v, ctx) => {
  const n = parseNumber(v);
  if (n == null) return null;
  if (!Number.isInteger(n) || n < 1 || n > 5) { ctx.addIssue({ code: "custom", message: "Välj 1–5" }); return z.NEVER; }
  return n;
});

export const wineSchema = z
  .object({
    pos_sku: z.string().trim().min(1, "Artikelnummer krävs").max(64, "För långt artikelnummer"),
    name: z.string().trim().min(1, "Namn krävs").max(200, "För långt namn"),
    producer: optText,
    vintage: z.unknown().transform((v, ctx) => {
      const n = parseNumber(v);
      if (n == null) return null;
      if (!Number.isInteger(n) || n < 1900 || n > 2100) { ctx.addIssue({ code: "custom", message: "Årgång 1900–2100, eller tomt för NV" }); return z.NEVER; }
      return n;
    }),
    country: optText,
    region: optText,
    grapes: z.string().transform((s) => s.split(",").map((g) => g.trim()).filter(Boolean)),
    style: z.enum(STYLES, { message: "Välj stil" }),
    tasting_notes: optText,
    food_pairings: optText,
    bottle_size_cl: num("Ange flaskstorlek i cl").transform((n) => n ?? 75),
    bottle_price_inc_vat: num("Ange ett pris").refine((n) => n != null, "Flaskpris krävs"),
    glass_price_inc_vat: num("Ange ett pris"),
    purchase_price_ex_vat: num("Ange ett pris"),
    is_by_the_glass: z.boolean(),
    is_active: z.boolean(),
    body: taste,
    sweetness: taste,
    acidity: taste,
    initial_bottles: z.unknown().transform((v, ctx) => {
      const n = parseNumber(v);
      if (n == null) return 0;
      if (!Number.isInteger(n) || n < 0 || n > 1000) { ctx.addIssue({ code: "custom", message: "Ange ett heltal" }); return z.NEVER; }
      return n;
    }),
  })
  .superRefine((w, ctx) => {
    if (w.is_by_the_glass && w.glass_price_inc_vat == null) {
      ctx.addIssue({ code: "custom", path: ["glass_price_inc_vat"], message: "Ange glaspris när vinet säljs på glas" });
    }
  });

export type WineInput = z.output<typeof wineSchema> & { bottle_price_inc_vat: number };

export type ParseResult = { success: true; data: WineInput } | { success: false; errors: Record<string, string> };

export function parseWineForm(fd: FormData): ParseResult {
  const get = (k: string) => (fd.get(k) ?? "") as string;
  const raw = {
    pos_sku: get("pos_sku"), name: get("name"), producer: get("producer"), vintage: get("vintage"),
    country: get("country"), region: get("region"), grapes: get("grapes"), style: get("style"),
    tasting_notes: get("tasting_notes"), food_pairings: get("food_pairings"), bottle_size_cl: get("bottle_size_cl"),
    bottle_price_inc_vat: get("bottle_price_inc_vat"), glass_price_inc_vat: get("glass_price_inc_vat"),
    purchase_price_ex_vat: get("purchase_price_ex_vat"),
    is_by_the_glass: fd.get("is_by_the_glass") === "on", is_active: fd.get("is_active") === "on",
    body: get("body"), sweetness: get("sweetness"), acidity: get("acidity"), initial_bottles: get("initial_bottles"),
  };
  const r = wineSchema.safeParse(raw);
  if (r.success) return { success: true, data: r.data as WineInput };
  const errors: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return { success: false, errors };
}
