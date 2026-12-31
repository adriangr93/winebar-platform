import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { formatStock, stockLevel, stockValue, type StockLevel } from "@/lib/inventory";
import { formatPrice, STYLE_ORDER, STYLE_TITLES, type WineStyle } from "@/lib/menu";
import { createClient } from "@/lib/supabase/server";
import { StockActions } from "./stock-actions";

export const metadata: Metadata = { title: "Lager" };

const LEVEL_TEXT: Record<StockLevel, string> = { out: "Slut", low: "Lågt saldo", ok: "" };
const LEVEL_CLASS: Record<StockLevel, string> = { out: "border-danger text-danger", low: "border-accent text-accent", ok: "" };
const linkBtn = "inline-flex min-h-11 items-center rounded-full border border-line px-4 text-fg no-underline hover:bg-raised hover:text-fg";

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const style = typeof sp.style === "string" && (STYLE_ORDER as string[]).includes(sp.style) ? (sp.style as WineStyle) : null;
  const lowOnly = sp.level === "low";

  const supabase = await createClient();
  const [{ data: wines, error }, { data: settings }, costs] = await Promise.all([
    supabase
      .from("wines")
      .select("id,pos_sku,name,producer,vintage,style,bottle_size_cl,stock_bottles_sealed,stock_open_cl,is_sold_out,is_by_the_glass")
      .eq("is_active", true)
      .order("name"),
    supabase.from("venue_settings").select("low_stock_threshold_bottles").maybeSingle(),
    // Inköpspriser hämtas bara för ägaren. RLS stoppar dem också för personal.
    isAdmin ? supabase.from("wine_costs").select("wine_id,purchase_price_ex_vat") : Promise.resolve({ data: null }),
  ]);
  const threshold = settings?.low_stock_threshold_bottles ?? 3;
  const all = (wines ?? []).map((w) => ({ ...w, level: stockLevel(w, threshold) }));
  const styleRank = (s: WineStyle) => STYLE_ORDER.indexOf(s);
  const shown = all
    .filter((w) =>
      (!style || w.style === style) &&
      (!lowOnly || w.level !== "ok") &&
      (!q || [w.name, w.producer ?? "", w.pos_sku].some((s) => s.toLowerCase().includes(q))),
    )
    .sort((a, b) => styleRank(a.style) - styleRank(b.style) || a.name.localeCompare(b.name, "sv"));
  const lowCount = all.filter((w) => w.level !== "ok").length;

  let value: number | null = null;
  let missingCost = 0;
  if (isAdmin && costs.data) {
    const cost = new Map(costs.data.map((c) => [c.wine_id, Number(c.purchase_price_ex_vat)]));
    value = 0;
    for (const w of all) {
      const c = cost.get(w.id);
      if (c == null) { missingCost++; continue; }
      value += stockValue(w.stock_bottles_sealed, Number(w.stock_open_cl), Number(w.bottle_size_cl), c);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Lager</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/inventory/inleverans" className={linkBtn}>Leverans med flera viner</Link>
          <Link href="/admin/inventory/count" className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 font-medium text-bg no-underline hover:bg-accent-strong hover:text-bg">Inventering</Link>
        </div>
      </div>

      {isAdmin && value != null && (
        <p className="rounded-2xl border border-line bg-card px-4 py-3 text-sm text-muted">
          Lagervärde exkl. moms: <strong className="text-fg">{formatPrice(Math.round(value))}</strong>
          {missingCost > 0 && <span className="text-faint"> ({missingCost} {missingCost === 1 ? "vin saknar" : "viner saknar"} inköpspris)</span>}
          <span className="text-faint"> · syns bara för dig</span>
        </p>
      )}

      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Sök namn, producent, artikelnummer" aria-label="Sök" className="min-h-11 flex-[999_1_240px] rounded-xl border border-line bg-card px-3 text-[15px]" />
        <select name="style" defaultValue={style ?? ""} aria-label="Stil" className="min-h-11 rounded-xl border border-line bg-card px-3">
          <option value="">Alla stilar</option>
          {STYLE_ORDER.map((s) => <option key={s} value={s}>{STYLE_TITLES[s]}</option>)}
        </select>
        <select name="level" defaultValue={lowOnly ? "low" : ""} aria-label="Saldo" className="min-h-11 rounded-xl border border-line bg-card px-3">
          <option value="">Alla saldon</option>
          <option value="low">Lågt saldo och slut ({lowCount})</option>
        </select>
        <button type="submit" className="min-h-11 cursor-pointer rounded-full border border-line px-4">Visa</button>
      </form>

      {error && <p className="text-danger">Kunde inte hämta lagret: {error.message}</p>}
      <p className="text-sm text-faint">{shown.length} viner · lågt saldo under {threshold} förseglade flaskor</p>

      <ul aria-label="Lagersaldo" className="grid gap-3 lg:grid-cols-2">
        {shown.map((w) => (
          <li key={w.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link href={`/admin/inventory/${w.id}`} className="font-medium text-fg no-underline hover:underline">
                  {w.name}{w.vintage ? ` ${w.vintage}` : ""}
                </Link>
                <span className="text-xs text-faint">{[STYLE_TITLES[w.style], w.producer, w.pos_sku, w.is_by_the_glass ? "Glas" : null].filter(Boolean).join(" · ")}</span>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-lg font-semibold tabular-nums" aria-label="Saldo">{formatStock(w.stock_bottles_sealed, Number(w.stock_open_cl))}</span>
                {w.level !== "ok" && <span className={`rounded-full border px-2 py-0.5 text-xs ${LEVEL_CLASS[w.level]}`}>{LEVEL_TEXT[w.level]}</span>}
              </div>
            </div>
            <StockActions wine={{ id: w.id, name: w.name, bottleSizeCl: Number(w.bottle_size_cl), openCl: Number(w.stock_open_cl) }} />
          </li>
        ))}
      </ul>
      {shown.length === 0 && !error && <p className="text-muted">Inga viner matchar.</p>}
    </div>
  );
}
