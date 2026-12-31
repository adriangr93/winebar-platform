import { addDays, isIsoDate } from "./booking";
import type { WineStyle } from "./menu";

// Hjälpfunktioner för marginalöversikten (/admin/dashboard). Själva beräkningen
// görs i databasen (margin_overview), här finns period, formatering och typer.

export type PeriodPreset = "this_week" | "last_week" | "this_month" | "last_month" | "last_30" | "custom";
export type Period = { preset: PeriodPreset; from: string; to: string };

export const PRESET_LABELS: Record<Exclude<PeriodPreset, "custom">, string> = {
  this_week: "Denna vecka",
  last_week: "Förra veckan",
  this_month: "Denna månad",
  last_month: "Förra månaden",
  last_30: "Senaste 30 dagarna",
};

const MAX_DAYS = 366;

function mondayOf(date: string): string {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = söndag
  return addDays(date, -((dow + 6) % 7));
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

const validDate = (s: unknown): s is string =>
  typeof s === "string" && isIsoDate(s) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;

export function resolvePeriod(sp: { period?: unknown; from?: unknown; to?: unknown }, today: string): Period {
  if (validDate(sp.from) && validDate(sp.to)) {
    const span = daysBetween(sp.from, sp.to);
    if (span >= 0 && span <= MAX_DAYS) return { preset: "custom", from: sp.from, to: sp.to };
  }
  const monthStart = `${today.slice(0, 7)}-01`;
  switch (sp.period) {
    case "last_week": {
      const m = addDays(mondayOf(today), -7);
      return { preset: "last_week", from: m, to: addDays(m, 6) };
    }
    case "this_month":
      return { preset: "this_month", from: monthStart, to: today };
    case "last_month": {
      const end = addDays(monthStart, -1);
      return { preset: "last_month", from: `${end.slice(0, 7)}-01`, to: end };
    }
    case "last_30":
      return { preset: "last_30", from: addDays(today, -29), to: today };
    default:
      return { preset: "this_week", from: mondayOf(today), to: today };
  }
}

const pct = new Intl.NumberFormat("sv-SE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kr = new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 0 });

export function formatPercent(x: number | null): string {
  return x == null ? "–" : `${pct.format(x * 100)} %`;
}

export function formatPoints(x: number | null): string {
  if (x == null) return "–";
  const v = pct.format(Math.abs(x) * 100);
  return `${x < 0 ? "−" : "+"}${v} p.e.`;
}

export function formatKr(x: number): string {
  const v = kr.format(Math.abs(Math.round(x)));
  return `${x < -0.5 ? "−" : ""}${v} kr`;
}

export function marginTone(margin: number | null, target: number): "good" | "bad" | "none" {
  if (margin == null) return "none";
  return margin >= target ? "good" : "bad";
}

// ---------- Svaret från margin_overview ----------

export type Summary = {
  revenue_ex_vat: number; cogs_ex_vat: number; theoretical_profit: number;
  spoilage_cost: number; tasting_cost: number; count_variance: number; actual_profit: number;
  theoretical_margin: number | null; actual_margin: number | null;
  unpriced_sales: number; sales_count: number;
};
export type VarianceRow = { wine_id: string; name: string; spoilage_cost: number; tasting_cost: number; count_variance: number; total: number };
export type AssortmentRow = {
  wine_id: string; name: string; style: WineStyle; is_active: boolean;
  glasses_sold: number; bottles_sold: number; cl_sold: number; revenue_ex_vat: number; profit: number;
  margin: number | null; stock_value: number | null; days_since_sale: number | null;
  is_bestseller: boolean; ties_up_capital: boolean;
};
export type WeekRow = { week_start: string; revenue_ex_vat: number; theoretical_margin: number | null; actual_margin: number | null };
export type Overview = {
  from: string; to: string; targetMargin: number;
  current: Summary; previous: Summary; winesMissingCost: number;
  variance: VarianceRow[]; assortment: AssortmentRow[]; weekly: WeekRow[];
};

const n = (v: unknown): number => Number(v ?? 0);
const nn = (v: unknown): number | null => (v == null ? null : Number(v));

function parseSummary(s: Record<string, unknown>): Summary {
  return {
    revenue_ex_vat: n(s.revenue_ex_vat), cogs_ex_vat: n(s.cogs_ex_vat), theoretical_profit: n(s.theoretical_profit),
    spoilage_cost: n(s.spoilage_cost), tasting_cost: n(s.tasting_cost), count_variance: n(s.count_variance),
    actual_profit: n(s.actual_profit), theoretical_margin: nn(s.theoretical_margin), actual_margin: nn(s.actual_margin),
    unpriced_sales: n(s.unpriced_sales), sales_count: n(s.sales_count),
  };
}

type Obj = Record<string, unknown>;

export function parseOverview(raw: unknown): Overview {
  const j = raw as Obj;
  const period = j.period as Obj;
  return {
    from: String(period.from), to: String(period.to), targetMargin: n(j.target_margin),
    current: parseSummary(j.current as Obj), previous: parseSummary(j.previous as Obj),
    winesMissingCost: n(j.wines_missing_cost),
    variance: ((j.variance_by_wine as Obj[]) ?? []).map((r) => ({
      wine_id: String(r.wine_id), name: String(r.name), spoilage_cost: n(r.spoilage_cost),
      tasting_cost: n(r.tasting_cost), count_variance: n(r.count_variance), total: n(r.total),
    })),
    assortment: ((j.assortment as Obj[]) ?? []).map((r) => ({
      wine_id: String(r.wine_id), name: String(r.name), style: r.style as WineStyle, is_active: Boolean(r.is_active),
      glasses_sold: n(r.glasses_sold), bottles_sold: n(r.bottles_sold), cl_sold: n(r.cl_sold),
      revenue_ex_vat: n(r.revenue_ex_vat), profit: n(r.profit), margin: nn(r.margin),
      stock_value: nn(r.stock_value), days_since_sale: nn(r.days_since_sale),
      is_bestseller: Boolean(r.is_bestseller), ties_up_capital: Boolean(r.ties_up_capital),
    })),
    weekly: ((j.weekly as Obj[]) ?? []).map((r) => ({
      week_start: String(r.week_start), revenue_ex_vat: n(r.revenue_ex_vat),
      theoretical_margin: nn(r.theoretical_margin), actual_margin: nn(r.actual_margin),
    })),
  };
}

// ---------- Sortering av sortimentet ----------

export type AssortmentSort = "profit" | "revenue" | "margin" | "sold" | "stock" | "idle" | "name";
export const SORT_LABELS: Record<AssortmentSort, string> = {
  profit: "Bruttovinst", revenue: "Intäkt", margin: "TG", sold: "Sålt", stock: "Lagervärde", idle: "Sedan försäljning", name: "Namn",
};

type Sortable = Pick<AssortmentRow, "name" | "profit" | "revenue_ex_vat" | "margin" | "cl_sold" | "stock_value" | "days_since_sale">;

export function sortAssortment<T extends Sortable>(rows: T[], sort: unknown): T[] {
  const key = (typeof sort === "string" && sort in SORT_LABELS ? sort : "profit") as AssortmentSort;
  const desc = (f: (r: T) => number) => (a: T, b: T) => f(b) - f(a) || a.name.localeCompare(b.name, "sv");
  const cmp: Record<AssortmentSort, (a: T, b: T) => number> = {
    profit: desc((r) => r.profit),
    revenue: desc((r) => r.revenue_ex_vat),
    margin: desc((r) => r.margin ?? -Infinity),
    sold: desc((r) => r.cl_sold),
    stock: desc((r) => r.stock_value ?? -Infinity),
    idle: desc((r) => r.days_since_sale ?? Infinity),
    name: (a, b) => a.name.localeCompare(b.name, "sv"),
  };
  return [...rows].sort(cmp[key]);
}
