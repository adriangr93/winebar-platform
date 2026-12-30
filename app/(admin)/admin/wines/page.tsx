import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { formatPrice, STYLE_ORDER, STYLE_TITLES, type WineStyle } from "@/lib/menu";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Vinregister" };

export default async function WinesPage({ searchParams }: PageProps<"/admin/wines">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const style = typeof sp.style === "string" && (STYLE_ORDER as string[]).includes(sp.style) ? (sp.style as WineStyle) : null;
  const status = sp.status === "inactive" ? "inactive" : sp.status === "all" ? "all" : "active";

  const supabase = await createClient();
  const [{ data: wines, error }, { data: margins }] = await Promise.all([
    supabase.from("wines").select("id,pos_sku,name,producer,grapes,style,glass_price_inc_vat,bottle_price_inc_vat,is_by_the_glass,stock_bottles_sealed,stock_open_cl,is_active,is_sold_out").order("name"),
    supabase.from("v_wine_margins").select("wine_id,bottle_margin"),
  ]);
  const marginById = new Map((margins ?? []).map((m) => [m.wine_id, m.bottle_margin]));
  const shown = (wines ?? []).filter((w) =>
    (status === "all" || (status === "active") === w.is_active) &&
    (!style || w.style === style) &&
    (!q || [w.name, w.producer ?? "", w.pos_sku, w.grapes.join(" ")].some((s) => s.toLowerCase().includes(q))),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Vinregister</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/wines/import" className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-fg no-underline hover:bg-raised hover:text-fg">Importera</Link>
          <Link href="/admin/wines/new" className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 font-medium text-bg no-underline hover:bg-accent-strong hover:text-bg">Nytt vin</Link>
        </div>
      </div>

      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Sök namn, producent, druva, artikelnummer" aria-label="Sök" className="min-h-11 flex-[999_1_240px] rounded-xl border border-line bg-card px-3 text-[15px]" />
        <select name="style" defaultValue={style ?? ""} aria-label="Stil" className="min-h-11 rounded-xl border border-line bg-card px-3">
          <option value="">Alla stilar</option>
          {STYLE_ORDER.map((s) => <option key={s} value={s}>{STYLE_TITLES[s]}</option>)}
        </select>
        <select name="status" defaultValue={status} aria-label="Status" className="min-h-11 rounded-xl border border-line bg-card px-3">
          <option value="active">Aktiva</option>
          <option value="inactive">Inaktiva</option>
          <option value="all">Alla</option>
        </select>
        <button type="submit" className="min-h-11 cursor-pointer rounded-full border border-line px-4">Visa</button>
      </form>

      {error && <p className="text-danger">Kunde inte hämta vinerna: {error.message}</p>}
      <p className="text-sm text-faint">{shown.length} viner</p>

      <ul aria-label="Viner" className="flex flex-col gap-2 md:hidden">
        {shown.map((w) => {
          const m = marginById.get(w.id);
          return (
            <li key={w.id}>
              <Link href={`/admin/wines/${w.id}`} className="flex flex-col gap-1 rounded-2xl border border-line bg-card p-4 no-underline">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-medium text-fg">{w.name}</span>
                  <span className="shrink-0 text-sm text-faint">{!w.is_active ? "Inaktivt" : w.is_sold_out ? "Slut" : "Aktivt"}</span>
                </span>
                <span className="text-xs text-faint">{[STYLE_TITLES[w.style], w.producer, w.pos_sku].filter(Boolean).join(" · ")}</span>
                <span className="flex flex-wrap gap-x-4 text-sm text-muted">
                  <span>Flaska {formatPrice(w.bottle_price_inc_vat)}</span>
                  {w.is_by_the_glass && w.glass_price_inc_vat != null && <span>Glas {formatPrice(w.glass_price_inc_vat)}</span>}
                  <span>TG {m == null ? "–" : `${Math.round(m * 100)} %`}</span>
                  <span>{w.stock_bottles_sealed} fl{Number(w.stock_open_cl) !== 0 ? ` + ${w.stock_open_cl} cl` : ""}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-line md:block">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-card text-faint">
            <tr>
              <th className="p-3 font-medium">Namn</th>
              <th className="p-3 font-medium">Stil</th>
              <th className="p-3 font-medium text-right">Glas</th>
              <th className="p-3 font-medium text-right">Flaska</th>
              <th className="p-3 font-medium text-right">TG flaska</th>
              <th className="p-3 font-medium text-right">Saldo</th>
              <th className="p-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((w) => {
              const m = marginById.get(w.id);
              return (
                <tr key={w.id} className="border-t border-line">
                  <td className="p-3">
                    <Link href={`/admin/wines/${w.id}`} className="font-medium">{w.name}</Link>
                    <div className="text-xs text-faint">{[w.producer, w.pos_sku].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="p-3">{STYLE_TITLES[w.style]}</td>
                  <td className="p-3 text-right">{w.is_by_the_glass && w.glass_price_inc_vat != null ? formatPrice(w.glass_price_inc_vat) : "–"}</td>
                  <td className="p-3 text-right">{formatPrice(w.bottle_price_inc_vat)}</td>
                  <td className="p-3 text-right">{m == null ? "–" : `${Math.round(m * 100)} %`}</td>
                  <td className="p-3 text-right">{w.stock_bottles_sealed} fl{Number(w.stock_open_cl) !== 0 ? ` + ${w.stock_open_cl} cl` : ""}</td>
                  <td className="p-3">{!w.is_active ? "Inaktivt" : w.is_sold_out ? "Slut" : "Aktivt"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
