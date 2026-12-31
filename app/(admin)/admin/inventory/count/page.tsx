import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { todayIn } from "@/lib/booking";
import { formatChangeCl, varianceCl } from "@/lib/inventory";
import { formatPrice, STYLE_ORDER, STYLE_TITLES } from "@/lib/menu";
import { createClient } from "@/lib/supabase/server";
import { CountForm } from "./count-form";

export const metadata: Metadata = { title: "Inventering" };

const dateFmt = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const kr = (n: number) => `${n < 0 ? "−" : n > 0 ? "+" : ""}${formatPrice(Math.abs(Math.round(n)))}`;

export default async function CountPage() {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const supabase = await createClient();
  const [{ data: wines, error }, history] = await Promise.all([
    supabase.from("wines").select("id,name,vintage,producer,pos_sku,style,bottle_size_cl").eq("is_active", true).order("name"),
    // Avvikelse i kronor avslöjar inköpspriset, så historiken hämtas bara för ägaren (och RLS stoppar personal).
    isAdmin
      ? supabase
          .from("inventory_counts")
          .select("count_date,wine_id,expected_bottles,counted_bottles,expected_open_cl,counted_open_cl,variance_value_ex_vat,wines(name,bottle_size_cl)")
          .order("count_date", { ascending: false })
          .limit(1000)
      : Promise.resolve({ data: null }),
  ]);

  const rows = (wines ?? [])
    .sort((a, b) => STYLE_ORDER.indexOf(a.style) - STYLE_ORDER.indexOf(b.style) || a.name.localeCompare(b.name, "sv"))
    .map((w) => ({
      id: w.id,
      name: `${w.name}${w.vintage ? ` ${w.vintage}` : ""}`,
      meta: [w.producer, w.pos_sku].filter(Boolean).join(" · "),
      style: STYLE_TITLES[w.style],
      bottleSizeCl: Number(w.bottle_size_cl),
    }));

  // Ägarens sammanställning per inventeringsdatum.
  type H = NonNullable<typeof history.data>[number];
  const byDate = new Map<string, H[]>();
  for (const h of history.data ?? []) byDate.set(h.count_date, [...(byDate.get(h.count_date) ?? []), h]);
  const dates = [...byDate.keys()].slice(0, 6);

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/inventory" className="text-sm">← Lager</Link>
      <div>
        <h1 className="font-display text-3xl font-semibold">Inventering</h1>
        <p className="text-muted">Räkna förseglade flaskor och uppskatta öppnade. Det du fyller i sparas på den här enheten tills du skickar. Viner du inte fyller i lämnas orörda.</p>
      </div>
      {error && <p className="text-danger">Kunde inte hämta vinerna: {error.message}</p>}
      <CountForm wines={rows} defaultDate={todayIn()} />

      {isAdmin && (
        <section aria-labelledby="hist" className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 id="hist" className="font-display text-xl font-semibold">Tidigare inventeringar <span className="text-sm font-normal text-faint">· syns bara för dig</span></h2>
          {dates.length === 0 && <p className="text-muted">Ingen inventering gjord än.</p>}
          {dates.map((d, i) => {
            const list = byDate.get(d)!;
            const total = list.reduce((s, h) => s + Number(h.variance_value_ex_vat ?? 0), 0);
            const unvalued = list.filter((h) => h.variance_value_ex_vat == null).length;
            const diffs = list
              .map((h) => {
                const size = Number(h.wines?.bottle_size_cl ?? 75);
                return { ...h, size, cl: varianceCl({ bottles: h.expected_bottles, openCl: Number(h.expected_open_cl) }, { bottles: h.counted_bottles, openCl: Number(h.counted_open_cl) }, size) };
              })
              .filter((h) => h.cl !== 0)
              .sort((a, b) => Number(a.variance_value_ex_vat ?? 0) - Number(b.variance_value_ex_vat ?? 0));
            return (
              <details key={d} open={i === 0} className="rounded-2xl border border-line bg-card">
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <span className="font-medium">{dateFmt.format(new Date(`${d}T12:00:00Z`))}</span>
                  <span className="text-sm text-muted">
                    {list.length} viner · {diffs.length} med avvikelse · <strong className={total < 0 ? "text-danger" : "text-fg"}>{kr(total)}</strong> exkl. moms
                    {unvalued > 0 && <span className="text-faint"> ({unvalued} utan inköpspris)</span>}
                  </span>
                </summary>
                {diffs.length > 0 && (
                  <ul className="flex flex-col divide-y divide-line border-t border-line">
                    {diffs.map((h) => (
                      <li key={h.wine_id} className="flex flex-wrap justify-between gap-x-4 px-4 py-2 text-sm">
                        <Link href={`/admin/inventory/${h.wine_id}`} className="text-fg">{h.wines?.name ?? "Okänt vin"}</Link>
                        <span className="tabular-nums text-muted">
                          {formatChangeCl(h.cl, h.size)} · {h.variance_value_ex_vat == null ? "–" : kr(Number(h.variance_value_ex_vat))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            );
          })}
        </section>
      )}
    </div>
  );
}
