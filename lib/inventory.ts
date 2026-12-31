// Ren lagerlogik för /admin/inventory, delad mellan server, klient och tester.
import type { Database } from "./types/database";
import { parseNumber } from "./numbers";

export type MovementType = Database["public"]["Enums"]["movement_type"];
export type ManualType = "restock" | "spoilage" | "staff_tasting" | "manual_adjustment";
export const MANUAL_TYPES: ManualType[] = ["restock", "spoilage", "staff_tasting", "manual_adjustment"];

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  pos_sale_glass: "Glas sålt",
  pos_sale_bottle: "Flaska såld",
  pos_refund: "Retur",
  restock: "Inleverans",
  spoilage: "Svinn",
  staff_tasting: "Provning",
  manual_adjustment: "Justering",
};

export const ACTION_TITLES: Record<ManualType, string> = {
  restock: "Inleverans",
  spoilage: "Svinn",
  staff_tasting: "Provning",
  manual_adjustment: "Justera",
};

export const SPOILAGE_REASONS = ["Korkat", "Oxiderat", "Trasig flaska", "Öppnad för länge", "Annat"] as const;

// Andelar av en flaska som snabbknappar vid inventering av öppnade flaskor.
export const FRACTIONS = [
  { label: "0", value: 0 },
  { label: "¼", value: 0.25 },
  { label: "½", value: 0.5 },
  { label: "¾", value: 0.75 },
] as const;

export function fractionToCl(fraction: number, bottleSizeCl: number): number {
  return roundCl(fraction * bottleSizeCl);
}

export function roundCl(cl: number): number {
  return Math.round(cl * 10) / 10;
}

// "3 fl + 40 cl", "3 fl", "0 fl − 10 cl"
export function formatStock(bottles: number, openCl: number): string {
  const cl = Number(openCl);
  if (cl === 0) return `${bottles} fl`;
  return `${bottles} fl ${cl < 0 ? "−" : "+"} ${formatCl(Math.abs(cl))}`;
}

export function formatCl(cl: number): string {
  return `${String(roundCl(cl)).replace(".", ",")} cl`;
}

// Förändring med tecken i flaskor och cl: "+6 fl", "−15 cl", "−1 fl −20 cl".
export function formatChangeCl(quantityCl: number, bottleSizeCl: number): string {
  const q = Number(quantityCl);
  if (q === 0) return "±0";
  const sign = q < 0 ? "−" : "+";
  const abs = Math.abs(q);
  const bottles = Math.floor(abs / bottleSizeCl + 1e-9);
  const rest = roundCl(abs - bottles * bottleSizeCl);
  const parts = [];
  if (bottles) parts.push(`${sign}${bottles} fl`);
  if (rest) parts.push(`${sign}${formatCl(rest)}`);
  return parts.join(" ");
}

export type StockLevel = "out" | "low" | "ok";

export function stockLevel(w: { stock_bottles_sealed: number; is_sold_out: boolean | null }, threshold: number): StockLevel {
  if (w.is_sold_out) return "out";
  if (w.stock_bottles_sealed < threshold) return "low";
  return "ok";
}

export type MovementInput = { wineId: string; type: ManualType; bottles: number; cl: number; note: string | null };
export type Parsed<T> = { success: true; data: T } | { success: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function intOrZero(v: unknown): number | null {
  const n = parseNumber(v);
  if (n == null) return 0;
  return Number.isInteger(n) ? n : null;
}

function clOrZero(v: unknown): number | null {
  const n = parseNumber(v);
  if (n == null) return 0;
  return Number.isNaN(n) ? null : roundCl(n);
}

// Formuläret i panelen. Svinn och justering kräver orsak, justering har tecken.
export function parseMovementForm(fd: FormData): Parsed<MovementInput> {
  const wineId = String(fd.get("wine_id") ?? "");
  const type = String(fd.get("type") ?? "") as ManualType;
  if (!UUID.test(wineId)) return { success: false, error: "Vinet hittades inte." };
  if (!MANUAL_TYPES.includes(type)) return { success: false, error: "Okänd åtgärd." };

  let bottles = intOrZero(fd.get("bottles"));
  let cl = clOrZero(fd.get("cl"));
  if (bottles == null) return { success: false, error: "Ange hela flaskor." };
  if (cl == null) return { success: false, error: "Ange cl som ett tal." };

  if (type === "manual_adjustment") {
    if (fd.get("direction") === "minus") {
      bottles = -Math.abs(bottles);
      cl = -Math.abs(cl);
    } else {
      bottles = Math.abs(bottles);
      cl = Math.abs(cl);
    }
  } else if (bottles < 0 || cl < 0) {
    return { success: false, error: "Ange positiva mängder." };
  }
  if (bottles === 0 && cl === 0) return { success: false, error: "Ange antal flaskor eller cl." };
  if (Math.abs(bottles) > 1000 || Math.abs(cl) > 10000) return { success: false, error: "Mängden är orimligt stor." };
  if (type === "restock" && cl !== 0) return { success: false, error: "Inleverans anges i hela flaskor." };

  const reason = String(fd.get("reason") ?? "").trim();
  const text = String(fd.get("note") ?? "").trim().slice(0, 500);
  const note = [reason, text].filter(Boolean).join(": ") || null;
  if ((type === "spoilage" || type === "manual_adjustment") && !note) {
    return { success: false, error: type === "spoilage" ? "Välj en orsak." : "Skriv varför saldot justeras." };
  }
  return { success: true, data: { wineId, type, bottles, cl, note } };
}

export type DeliveryRow = { wine_id: string; bottles: number };

// Leverans med flera viner: fälten heter bottles_<wine_id>. Tomma fält hoppas över.
export function parseDeliveryForm(fd: FormData): Parsed<{ rows: DeliveryRow[]; note: string | null }> {
  const rows: DeliveryRow[] = [];
  for (const [key, value] of fd.entries()) {
    if (!key.startsWith("bottles_")) continue;
    const wine_id = key.slice("bottles_".length);
    if (!UUID.test(wine_id)) continue;
    const n = parseNumber(value);
    if (n == null || n === 0) continue;
    if (Number.isNaN(n) || !Number.isInteger(n) || n < 0 || n > 1000) {
      return { success: false, error: "Ange hela flaskor (0–1000) för varje vin." };
    }
    rows.push({ wine_id, bottles: n });
  }
  if (rows.length === 0) return { success: false, error: "Ange antal flaskor för minst ett vin." };
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;
  return { success: true, data: { rows, note } };
}

// Utkast för inventeringen. Sparas i localStorage per datum.
export type CountDraftRow = { bottles: string; fraction: number | null; cl: string };
export type CountDraft = Record<string, CountDraftRow>;
export type CountRow = { wine_id: string; counted_bottles: number; counted_open_cl: number };

export function draftKey(date: string): string {
  return `inventering:${date}`;
}

// En rad räknas som ifylld när antal förseglade flaskor är angivet.
// Öppnat = vald andel av flaskan + fritt antal cl.
export function draftRowToCount(wineId: string, row: CountDraftRow | undefined, bottleSizeCl: number): CountRow | "empty" | "invalid" {
  if (!row || row.bottles.trim() === "") return "empty";
  const bottles = parseNumber(row.bottles);
  const extra = parseNumber(row.cl);
  if (bottles == null || Number.isNaN(bottles) || !Number.isInteger(bottles) || bottles < 0) return "invalid";
  if (extra != null && (Number.isNaN(extra) || extra < 0)) return "invalid";
  const open = fractionToCl(row.fraction ?? 0, bottleSizeCl) + (extra ?? 0);
  return { wine_id: wineId, counted_bottles: bottles, counted_open_cl: roundCl(open) };
}

export function parseCountRows(json: unknown): Parsed<CountRow[]> {
  if (!Array.isArray(json) || json.length === 0) return { success: false, error: "Fyll i minst ett vin." };
  if (json.length > 500) return { success: false, error: "För många rader." };
  const rows: CountRow[] = [];
  const seen = new Set<string>();
  for (const r of json) {
    const id = String(r?.wine_id ?? "");
    const b = Number(r?.counted_bottles);
    const cl = Number(r?.counted_open_cl);
    if (!UUID.test(id) || seen.has(id)) return { success: false, error: "Ogiltig rad i inventeringen." };
    if (!Number.isInteger(b) || b < 0 || b > 10000) return { success: false, error: "Antal flaskor måste vara ett heltal ≥ 0." };
    if (!Number.isFinite(cl) || cl < 0 || cl > 10000) return { success: false, error: "Öppnat måste vara ≥ 0 cl." };
    seen.add(id);
    rows.push({ wine_id: id, counted_bottles: b, counted_open_cl: roundCl(cl) });
  }
  return { success: true, data: rows };
}

// Avvikelse i cl mellan räknat och förväntat saldo.
export function varianceCl(expected: { bottles: number; openCl: number }, counted: { bottles: number; openCl: number }, bottleSizeCl: number): number {
  return roundCl((counted.bottles - expected.bottles) * bottleSizeCl + (counted.openCl - Number(expected.openCl)));
}

// Lagervärde exkl. moms: förseglat + öppnat (negativt öppnat räknas som 0).
export function stockValue(bottles: number, openCl: number, bottleSizeCl: number, cost: number): number {
  return (bottles + Math.max(0, Number(openCl)) / bottleSizeCl) * cost;
}
