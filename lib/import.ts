import type { WineStyle } from "./menu";
import { parseNumber } from "./numbers";

// Import av viner från kalkylark. Allt här är rena funktioner; filen läses i
// webbläsaren och bara validerade rader skickas till servern (import_wines).

export const IMPORT_FIELDS = {
  pos_sku: "Artikelnummer",
  name: "Namn",
  producer: "Producent",
  vintage: "Årgång",
  country: "Land",
  region: "Region",
  grapes: "Druvor",
  style: "Stil",
  tasting_notes: "Smaknotis",
  food_pairings: "Passar till",
  bottle_size_cl: "Flaskstorlek (cl)",
  bottle_price_inc_vat: "Flaskpris",
  glass_price_inc_vat: "Glaspris",
  purchase_price_ex_vat: "Inköpspris",
  is_active: "Aktiv",
  is_by_the_glass: "På glas",
  body: "Fyllighet",
  sweetness: "Sötma",
  acidity: "Syra",
  add_bottles: "Antal flaskor",
} as const;

export type ImportField = keyof typeof IMPORT_FIELDS;

export type ImportRow = Partial<{
  pos_sku: string; name: string; producer: string; vintage: number; country: string; region: string;
  grapes: string[]; style: WineStyle; tasting_notes: string; food_pairings: string; bottle_size_cl: number;
  bottle_price_inc_vat: number; glass_price_inc_vat: number; purchase_price_ex_vat: number;
  is_active: boolean; is_by_the_glass: boolean; body: number; sweetness: number; acidity: number; add_bottles: number;
}>;

export type ParsedRow = { row: number; data: ImportRow; errors: string[] };

const norm = (s: string) => s.toLowerCase().normalize("NFC").replace(/[^a-z0-9åäöé]+/g, "");

const SYNONYMS: Record<ImportField, string[]> = {
  pos_sku: ["artikelnummer", "artnr", "artikelnr", "sku", "posku", "possku", "kassanummer", "plu"],
  name: ["namn", "name", "vin", "wine", "produkt", "benämning"],
  producer: ["producent", "producer", "tillverkare", "domän"],
  vintage: ["årgång", "vintage", "år"],
  country: ["land", "country"],
  region: ["region", "område", "distrikt"],
  grapes: ["druvor", "druva", "grapes", "grape", "druvsort", "druvsorter"],
  style: ["stil", "style", "typ", "färg", "kategori"],
  tasting_notes: ["smaknotis", "smaknotiser", "smak", "beskrivning", "tastingnotes", "notes"],
  food_pairings: ["passartill", "mat", "foodpairings", "food"],
  bottle_size_cl: ["flaskstorlek", "volym", "storlek", "cl", "bottlesize"],
  bottle_price_inc_vat: ["prisflaska", "flaskpris", "pris", "bottleprice", "prisinklmoms", "försäljningspris"],
  glass_price_inc_vat: ["glaspris", "prisglas", "glassprice"],
  purchase_price_ex_vat: ["inköpspris", "inköp", "purchaseprice", "cost", "nettopris", "inpris"],
  is_active: ["aktiv", "active", "aktivt"],
  is_by_the_glass: ["påglas", "glas", "bytheglass", "säljspåglas"],
  body: ["fyllighet", "body", "kropp"],
  sweetness: ["sötma", "sweetness"],
  acidity: ["syra", "acidity", "syrlighet"],
  add_bottles: ["antalflaskor", "antal", "flaskor", "inleverans", "lager", "bottles", "qty"],
};

const LOOKUP = new Map<string, ImportField>();
for (const [field, words] of Object.entries(SYNONYMS) as [ImportField, string[]][]) {
  for (const w of words) LOOKUP.set(norm(w), field);
  LOOKUP.set(norm(IMPORT_FIELDS[field]), field);
}

export function matchHeader(h: string): ImportField | null {
  return LOOKUP.get(norm(h)) ?? null;
}

// En kolumn per fält: den första som matchar vinner, senare dubbletter ignoreras.
export function autoMapping(header: string[]): (ImportField | null)[] {
  const used = new Set<ImportField>();
  return header.map((h) => {
    const f = matchHeader(h);
    if (!f || used.has(f)) return null;
    used.add(f);
    return f;
  });
}

export function parsePrice(s: unknown): number | null {
  return parseNumber(s);
}

export function parseBool(s: unknown): boolean | null | "invalid" {
  const v = String(s ?? "").trim().toLowerCase();
  if (v === "") return null;
  if (["ja", "j", "x", "1", "true", "yes", "y"].includes(v)) return true;
  if (["nej", "n", "0", "false", "no"].includes(v)) return false;
  return "invalid";
}

const STYLE_WORDS: Record<string, WineStyle> = {
  rött: "red", röd: "red", rod: "red", rott: "red", red: "red",
  vitt: "white", vit: "white", white: "white",
  bubbel: "sparkling", mousserande: "sparkling", sparkling: "sparkling", champagne: "sparkling", cava: "sparkling",
  orange: "orange", skalmacererat: "orange",
  rosé: "rose", rose: "rose", rosévin: "rose",
  sött: "sweet", söt: "sweet", sweet: "sweet", dessert: "sweet", dessertvin: "sweet",
  alkoholfritt: "non_alcoholic", alkoholfri: "non_alcoholic", nonalcoholic: "non_alcoholic", alkfri: "non_alcoholic",
};

export function parseStyle(s: unknown): WineStyle | null | "invalid" {
  const v = norm(String(s ?? ""));
  if (v === "") return null;
  return STYLE_WORDS[v] ?? "invalid";
}

export function splitHeader(table: unknown[][]): { header: string[]; body: { row: number; cells: string[] }[] } {
  const cellsOf = (r: unknown[]) => r.map((c) => (c == null ? "" : String(c).trim()));
  const isEmpty = (r: string[]) => r.every((c) => c === "");
  const rows = table.map(cellsOf);
  const h = rows.findIndex((r) => !isEmpty(r));
  if (h < 0) return { header: [], body: [] };
  return {
    header: rows[h],
    body: rows.slice(h + 1).map((cells, i) => ({ row: h + i + 2, cells })).filter((r) => !isEmpty(r.cells)),
  };
}

const TEXT_FIELDS = ["name", "producer", "country", "region", "tasting_notes", "food_pairings"] as const;
const PRICE_FIELDS = ["bottle_size_cl", "bottle_price_inc_vat", "glass_price_inc_vat", "purchase_price_ex_vat"] as const;
const TASTE_FIELDS = ["body", "sweetness", "acidity"] as const;

export function parseRows(body: { row: number; cells: string[] }[], mapping: (ImportField | null)[]): ParsedRow[] {
  const seen = new Set<string>();
  return body.map(({ row, cells }) => {
    const raw: Partial<Record<ImportField, string>> = {};
    mapping.forEach((f, i) => { if (f) raw[f] = (cells[i] ?? "").trim(); });
    const data: ImportRow = {};
    const errors: string[] = [];

    const sku = raw.pos_sku ?? "";
    if (!sku) errors.push("Artikelnummer saknas");
    else if (seen.has(sku)) errors.push("Dubblett i filen");
    else { seen.add(sku); data.pos_sku = sku; }
    if (sku) data.pos_sku = sku;

    for (const f of TEXT_FIELDS) if (raw[f]) data[f] = raw[f];
    if (raw.grapes) data.grapes = raw.grapes.split(/[,;/]/).map((g) => g.trim()).filter(Boolean);

    for (const f of PRICE_FIELDS) {
      const n = parsePrice(raw[f]);
      if (n == null) continue;
      if (Number.isNaN(n) || n < 0) errors.push(`${IMPORT_FIELDS[f]}: "${raw[f]}" är inget giltigt tal`);
      else data[f] = n;
    }
    if (raw.vintage) {
      const n = parseNumber(raw.vintage);
      if (raw.vintage.toUpperCase() === "NV") { /* inget årtal */ }
      else if (n == null || Number.isNaN(n) || !Number.isInteger(n) || n < 1900 || n > 2100) errors.push(`Årgång: "${raw.vintage}" ska vara 1900–2100 eller NV`);
      else data.vintage = n;
    }
    for (const f of TASTE_FIELDS) {
      if (!raw[f]) continue;
      const n = parseNumber(raw[f]);
      if (n == null || Number.isNaN(n) || !Number.isInteger(n) || n < 1 || n > 5) errors.push(`${IMPORT_FIELDS[f]}: "${raw[f]}" ska vara 1–5`);
      else data[f] = n;
    }
    if (raw.add_bottles) {
      const n = parseNumber(raw.add_bottles);
      if (n == null || Number.isNaN(n) || !Number.isInteger(n) || n < 0 || n > 1000) errors.push(`Antal flaskor: "${raw.add_bottles}" ska vara ett heltal`);
      else if (n > 0) data.add_bottles = n;
    }
    const style = parseStyle(raw.style);
    if (style === "invalid") errors.push(`Stil: "${raw.style}" känns inte igen`);
    else if (style) data.style = style;
    for (const f of ["is_active", "is_by_the_glass"] as const) {
      const b = parseBool(raw[f]);
      if (b === "invalid") errors.push(`${IMPORT_FIELDS[f]}: "${raw[f]}" ska vara ja eller nej`);
      else if (b !== null) data[f] = b;
    }
    return { row, data, errors };
  });
}

export type ExistingWine = Partial<Record<Exclude<ImportField, "add_bottles" | "pos_sku">, unknown>>;

export type PreviewRow = ParsedRow & { status: "new" | "update" | "error"; changes: string[]; addBottles: number };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null) || (a != null && b != null && Number(a) === Number(b) && !Number.isNaN(Number(a)));

export function diffRows(parsed: ParsedRow[], existing: Map<string, ExistingWine>): PreviewRow[] {
  return parsed.map((p) => {
    const errors = [...p.errors];
    const addBottles = p.data.add_bottles ?? 0;
    const old = p.data.pos_sku ? existing.get(p.data.pos_sku) : undefined;
    if (!old && errors.length === 0 && (!p.data.name || !p.data.style || p.data.bottle_price_inc_vat == null)) {
      errors.push("Nytt vin kräver namn, stil och flaskpris");
    }
    if (errors.length) return { ...p, errors, status: "error", changes: [], addBottles };
    if (!old) return { ...p, errors, status: "new", changes: [], addBottles };
    const changes = (Object.keys(p.data) as ImportField[])
      .filter((f) => f !== "pos_sku" && f !== "add_bottles" && !same(p.data[f], old[f as keyof ExistingWine]))
      .map((f) => IMPORT_FIELDS[f]);
    return { ...p, errors, status: "update", changes, addBottles };
  });
}
