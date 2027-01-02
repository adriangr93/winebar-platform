import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { formatDateSv, todayIn } from "@/lib/booking";
import {
  formatKr, formatPercent, formatPoints, marginTone, parseOverview, PRESET_LABELS, resolvePeriod, SORT_LABELS,
  sortAssortment, type AssortmentSort, type Period,
} from "@/lib/margins";
import { formatPrice, STYLE_TITLES } from "@/lib/menu";
import { createClient } from "@/lib/supabase/server";
import { MovementsLive } from "./movements-live";
import { TrendChart } from "./trend-chart";

export const metadata: Metadata = { title: "Översikt" };

const TONE: Record<"good" | "bad" | "none", string> = { good: "text-ok", bad: "text-danger", none: "text-faint" };
const card = "rounded-2xl border border-line bg-card p-4";
const th = "p-3 font-medium";

function periodQuery(p: Period, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams(p.preset === "custom" ? { from: p.from, to: p.to } : { period: p.preset });
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  return `?${q.toString()}`;
}

function periodTitle(p: Period): string {
  const range = p.from === p.to ? formatDateSv(p.from) : `${formatDateSv(p.from)} – ${formatDateSv(p.to)}`;
  return p.preset === "custom" ? range : `${PRESET_LABELS[p.preset]} (${range})`;
}

export default async function DashboardPage({ searchParams }: PageProps<"/admin/dashboard">) {
  await requireAdmin();
  const sp = await searchParams;
  const period = resolvePeriod(sp, todayIn());
  const sort = typeof sp.sort === "string" ? sp.sort : undefined;

  const supabase = await createClient();
  const [{ data: raw, error }, { data: prices }] = await Promise.all([
    supabase.rpc("margin_overview", { p_from: period.from, p_to: period.to }),
    supabase
      .from("v_price_targets")
      .select("wine_id,name,producer,style,is_by_the_glass,purchase_price_ex_vat,bottle_price_inc_vat,glass_price_inc_vat,bottle_margin,glass_margin,target_margin,bottle_price_for_target,glass_price_for_target")
      .eq("is_active", true)
      .order("name"),
  ]);

  if (error || !raw) {
    return <p className="text-danger">Kunde inte räkna fram översikten: {error?.message ?? "inget svar"}</p>;
  }
  const o = parseOverview(raw);
  const c = o.current;
  const target = o.targetMargin;
  const hasSales = c.sales_count > 0;
  const gapPoints = c.theoretical_margin != null && c.actual_margin != null ? c.theoretical_margin - c.actual_margin : null;
  const change = c.actual_margin != null && o.previous.actual_margin != null ? c.actual_margin - o.previous.actual_margin : null;
  const assortment = sortAssortment(o.assortment, sort);
  const sortKey = (sort && sort in SORT_LABELS ? sort : "profit") as AssortmentSort;
  const totalProfit = o.assortment.reduce((s, r) => s + r.profit, 0);

  const priceRows = (prices ?? []).map((p) => {
    const bm = p.bottle_margin == null ? null : Number(p.bottle_margin);
    const gm = p.is_by_the_glass && p.glass_margin != null ? Number(p.glass_margin) : null;
    const below = (bm != null && bm < target) || (gm != null && gm < target);
    return { ...p, bm, gm, below };
  });
  const withCost = priceRows.filter((p) => p.purchase_price_ex_vat != null).sort((a, b) => Number(b.below) - Number(a.below) || a.name.localeCompare(b.name, "sv"));
  const noCost = priceRows.filter((p) => p.purchase_price_ex_vat == null);
  const belowCount = withCost.filter((p) => p.below).length;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold">Översikt</h1>
          <MovementsLive />
        </div>
        <nav aria-label="Period" className="flex flex-wrap gap-2">
          {(Object.keys(PRESET_LABELS) as (keyof typeof PRESET_LABELS)[]).map((k) => (
            <Link
              key={k}
              href={`?period=${k}`}
              aria-current={period.preset === k ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 no-underline ${period.preset === k ? "border-accent bg-accent text-bg hover:text-bg" : "border-line text-fg hover:bg-raised hover:text-fg"}`}
            >
              {PRESET_LABELS[k]}
            </Link>
          ))}
          <form className="flex flex-wrap items-center gap-2">
            <input type="date" name="from" defaultValue={period.from} aria-label="Från" required className="min-h-11 rounded-xl border border-line bg-card px-3" />
            <span className="text-faint">–</span>
            <input type="date" name="to" defaultValue={period.to} aria-label="Till" required className="min-h-11 rounded-xl border border-line bg-card px-3" />
            <button type="submit" className="min-h-11 cursor-pointer rounded-full border border-line px-4">Visa</button>
          </form>
        </nav>
        <p className="text-sm text-muted">{periodTitle(period)} · alla belopp exkl. moms · syns bara för dig</p>
      </div>

      {/* ---------- Nyckeltal ---------- */}
      <section aria-labelledby="kpi" className="flex flex-col gap-3">
        <h2 id="kpi" className="sr-only">Nyckeltal</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className={card}>
            <p className="text-sm text-faint">Faktisk TG</p>
            <p className={`font-display text-3xl font-semibold ${TONE[marginTone(c.actual_margin, target)]}`}>{formatPercent(c.actual_margin)}</p>
            <p className="text-xs text-faint">Mål {formatPercent(target)}{change != null && ` · ${formatPoints(change)} mot perioden innan`}</p>
          </div>
          <div className={card}>
            <p className="text-sm text-faint">Intäkt</p>
            <p className="font-display text-3xl font-semibold">{formatKr(c.revenue_ex_vat)}</p>
            <p className="text-xs text-faint">Bruttovinst {formatKr(c.actual_profit)}</p>
          </div>
          <div className={card}>
            <p className="text-sm text-faint">Teoretisk TG</p>
            <p className={`font-display text-3xl font-semibold ${TONE[marginTone(c.theoretical_margin, target)]}`}>{formatPercent(c.theoretical_margin)}</p>
            <p className="text-xs text-faint">Utan svinn, provning och inventering</p>
          </div>
          <div className={card}>
            <p className="text-sm text-faint">Glapp</p>
            <p className={`font-display text-3xl font-semibold ${gapPoints != null && gapPoints > 0.005 ? "text-danger" : ""}`}>{gapPoints == null ? "–" : formatPoints(-gapPoints)}</p>
            <p className="text-xs text-faint">{hasSales ? `${formatKr(c.theoretical_profit - c.actual_profit)} mellan teori och verklighet` : "Teoretisk minus faktisk"}</p>
          </div>
        </div>
        {!hasSales && (
          <p className={`${card} text-sm text-muted`}>
            Ingen försäljning i perioden. Försäljningen kommer från kassan när den är kopplad. Prislistan och svinnet nedan visas ändå.
          </p>
        )}
        {(o.winesMissingCost > 0 || c.unpriced_sales > 0) && (
          <ul className="flex flex-col gap-1 text-sm text-accent">
            {o.winesMissingCost > 0 && (
              <li>{o.winesMissingCost} {o.winesMissingCost === 1 ? "aktivt vin saknar" : "aktiva viner saknar"} inköpspris. Deras försäljning räknas utan varukostnad, så TG blir för hög. <a href="#prislista">Se listan</a>.</li>
            )}
            {c.unpriced_sales > 0 && <li>{c.unpriced_sales} {c.unpriced_sales === 1 ? "försäljning saknade" : "försäljningar saknade"} pris från kassan och räknades med listpriset.</li>}
          </ul>
        )}
      </section>

      {/* ---------- Teori mot verklighet ---------- */}
      <section aria-labelledby="bridge" className="flex flex-col gap-3">
        <h2 id="bridge" className="font-display text-2xl font-semibold">Teori mot verklighet</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={card}><table className="w-full text-[15px]">
            <tbody>
              <tr><td className="py-1.5">Teoretisk bruttovinst</td><td className="py-1.5 text-right">{formatKr(c.theoretical_profit)}</td><td className="w-20 py-1.5 text-right text-faint">{formatPercent(c.theoretical_margin)}</td></tr>
              <tr><td className="py-1.5 text-muted">− Svinn</td><td className="py-1.5 text-right text-muted">{formatKr(-c.spoilage_cost)}</td><td /></tr>
              <tr><td className="py-1.5 text-muted">− Personalprovning</td><td className="py-1.5 text-right text-muted">{formatKr(-c.tasting_cost)}</td><td /></tr>
              <tr>
                <td className="py-1.5 text-muted">{c.count_variance >= 0 ? "+" : "−"} Inventeringsavvikelse<div className="text-xs text-faint">Vin som saknas utan förklaring: spill, för stora glas</div></td>
                <td className="py-1.5 text-right align-top text-muted">{formatKr(c.count_variance)}</td><td />
              </tr>
              <tr className="border-t border-line font-semibold">
                <td className="pt-2">Faktisk bruttovinst</td>
                <td className="pt-2 text-right">{formatKr(c.actual_profit)}</td>
                <td className={`pt-2 text-right ${TONE[marginTone(c.actual_margin, target)]}`}>{formatPercent(c.actual_margin)}</td>
              </tr>
            </tbody>
          </table></div>
          <div className={card}>
            <h3 className="mb-2 font-medium">Störst avvikelse per vin</h3>
            {o.variance.length === 0 ? (
              <p className="text-sm text-faint">Inget svinn, ingen provning och ingen inventeringsavvikelse i perioden.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-faint">
                  <tr><th className="py-1 text-left font-medium">Vin</th><th className="py-1 text-right font-medium">Svinn</th><th className="py-1 text-right font-medium">Provning</th><th className="py-1 text-right font-medium">Inventering</th><th className="py-1 text-right font-medium">Totalt</th></tr>
                </thead>
                <tbody>
                  {o.variance.slice(0, 8).map((v) => (
                    <tr key={v.wine_id} className="border-t border-line">
                      <td className="py-1.5"><Link href={`/admin/inventory/${v.wine_id}`}>{v.name}</Link></td>
                      <td className="py-1.5 text-right">{v.spoilage_cost ? formatKr(v.spoilage_cost) : "–"}</td>
                      <td className="py-1.5 text-right">{v.tasting_cost ? formatKr(v.tasting_cost) : "–"}</td>
                      <td className="py-1.5 text-right">{v.count_variance ? formatKr(-v.count_variance) : "–"}</td>
                      <td className="py-1.5 text-right font-medium">{formatKr(v.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>

      {/* ---------- Trend ---------- */}
      <section aria-labelledby="trend" className="flex flex-col gap-3">
        <h2 id="trend" className="font-display text-2xl font-semibold">Trend, 12 veckor</h2>
        <div className={card}><TrendChart weeks={o.weekly} target={target} /></div>
      </section>

      {/* ---------- Sortiment ---------- */}
      <section aria-labelledby="sortiment" className="flex flex-col gap-3">
        <h2 id="sortiment" className="font-display text-2xl font-semibold">Sortiment</h2>
        <p className="text-sm text-muted">
          <span className="text-accent">Bästsäljare</span> = mest sålt i perioden. <span className="text-danger">Binder kapital</span> = minst 1 000 kr i lager och inget sålt på 60 dagar.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-card text-faint">
              <tr>
                {([["name", "Vin", "left"], ["sold", "Sålt", "right"], ["revenue", "Intäkt", "right"], ["profit", "Bruttovinst", "right"], ["margin", "TG", "right"], ["stock", "Lagervärde", "right"], ["idle", "Senast såld", "right"]] as const).map(([k, label, align]) => (
                  <th key={k} className={`${th} ${align === "right" ? "text-right" : ""}`} aria-sort={sortKey === k ? (k === "name" ? "ascending" : "descending") : undefined}>
                    <Link href={periodQuery(period, { sort: k }) + "#sortiment"} className={sortKey === k ? "text-fg" : "text-faint"}>{label}{sortKey === k ? " ↓" : ""}</Link>
                  </th>
                ))}
                <th className={`${th} text-right`}>Andel</th>
              </tr>
            </thead>
            <tbody>
              {assortment.map((r) => (
                <tr key={r.wine_id} className="border-t border-line">
                  <td className="p-3">
                    <Link href={`/admin/wines/${r.wine_id}`} className="font-medium">{r.name}</Link>
                    <div className="flex flex-wrap gap-2 text-xs text-faint">
                      <span>{STYLE_TITLES[r.style]}</span>
                      {r.is_bestseller && <span className="text-accent">Bästsäljare</span>}
                      {r.ties_up_capital && <span className="text-danger">Binder kapital</span>}
                      {!r.is_active && <span>Inaktivt</span>}
                    </div>
                  </td>
                  <td className="p-3 text-right">
                    {r.glasses_sold > 0 && <div>{r.glasses_sold} glas</div>}
                    {r.bottles_sold !== 0 && <div>{String(r.bottles_sold).replace(".", ",").replace(/,0$/, "")} fl</div>}
                    {r.glasses_sold === 0 && r.bottles_sold === 0 && <span className="text-faint">–</span>}
                  </td>
                  <td className="p-3 text-right">{r.revenue_ex_vat ? formatKr(r.revenue_ex_vat) : "–"}</td>
                  <td className="p-3 text-right">{r.revenue_ex_vat ? formatKr(r.profit) : "–"}</td>
                  <td className={`p-3 text-right ${TONE[marginTone(r.margin, target)]}`}>{formatPercent(r.margin)}</td>
                  <td className="p-3 text-right">{r.stock_value == null ? <span className="text-faint">Saknar inköp</span> : formatKr(r.stock_value)}</td>
                  <td className="p-3 text-right">{r.days_since_sale == null ? <span className="text-faint">Aldrig</span> : r.days_since_sale === 0 ? "Idag" : `${r.days_since_sale} d sedan`}</td>
                  <td className="p-3 text-right">{totalProfit > 0 && r.profit > 0 ? formatPercent(r.profit / totalProfit) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------- Prislistan mot målet ---------- */}
      <section aria-labelledby="prislista-rubrik" id="prislista" className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-semibold" id="prislista-rubrik">Prislistan mot målet</h2>
        <p className="text-sm text-muted">
          {belowCount === 0 ? `Alla viner med inköpspris når ${formatPercent(target)}.` : `${belowCount} ${belowCount === 1 ? "vin ligger" : "viner ligger"} under ${formatPercent(target)} och visas först.`}{" "}
          &rdquo;Pris för målet&rdquo; är lägsta pris inkl. moms som ger målet, avrundat uppåt (flaska till tia, glas till femma).
        </p>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-card text-faint">
              <tr>
                <th className={th}>Vin</th>
                <th className={`${th} text-right`}>Inköp</th>
                <th className={`${th} text-right`}>Flaska</th>
                <th className={`${th} text-right`}>TG flaska</th>
                <th className={`${th} text-right`}>Pris för målet</th>
                <th className={`${th} text-right`}>Glas</th>
                <th className={`${th} text-right`}>TG glas</th>
                <th className={`${th} text-right`}>Pris för målet</th>
              </tr>
            </thead>
            <tbody>
              {withCost.map((p) => (
                <tr key={p.wine_id} className={`border-t border-line ${p.below ? "bg-danger/5" : ""}`}>
                  <td className="p-3">
                    <Link href={`/admin/wines/${p.wine_id}`} className="font-medium">{p.name}</Link>
                    <div className="text-xs text-faint">{[STYLE_TITLES[p.style], p.producer].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="p-3 text-right">{formatPrice(Number(p.purchase_price_ex_vat))}</td>
                  <td className="p-3 text-right">{formatPrice(Number(p.bottle_price_inc_vat))}</td>
                  <td className={`p-3 text-right ${TONE[marginTone(p.bm, target)]}`}>{formatPercent(p.bm)}</td>
                  <td className="p-3 text-right">{p.bm != null && p.bm < target ? <strong>{formatPrice(Number(p.bottle_price_for_target))}</strong> : <span className="text-faint">{formatPrice(Number(p.bottle_price_for_target))}</span>}</td>
                  <td className="p-3 text-right">{p.is_by_the_glass && p.glass_price_inc_vat != null ? formatPrice(Number(p.glass_price_inc_vat)) : "–"}</td>
                  <td className={`p-3 text-right ${TONE[marginTone(p.gm, target)]}`}>{formatPercent(p.gm)}</td>
                  <td className="p-3 text-right">{p.gm == null ? "–" : p.gm < target ? <strong>{formatPrice(Number(p.glass_price_for_target))}</strong> : <span className="text-faint">{formatPrice(Number(p.glass_price_for_target))}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {noCost.length > 0 && (
          <div className={card}>
            <h3 className="mb-1 font-medium">Saknar inköpspris</h3>
            <p className="mb-2 text-sm text-faint">Lägg in inköpspriset i vinregistret så räknas de med.</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {noCost.map((p) => <li key={p.wine_id}><Link href={`/admin/wines/${p.wine_id}`}>{p.name}</Link></li>)}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
