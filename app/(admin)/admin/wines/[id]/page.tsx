import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { setActive } from "../actions";
import { AddBottles } from "../add-bottles";
import { getVatRate } from "../data";
import { WineForm, type WineFormValues } from "../wine-form";

export const metadata: Metadata = { title: "Redigera vin" };

const str = (v: unknown) => (v == null ? "" : String(v));

export default async function EditWinePage({ params }: PageProps<"/admin/wines/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: w }, { data: cost }] = await Promise.all([
    supabase.from("wines").select("*").eq("id", id).maybeSingle(),
    supabase.from("wine_costs").select("purchase_price_ex_vat").eq("wine_id", id).maybeSingle(),
  ]);
  if (!w) notFound();

  const initial: WineFormValues = {
    id: w.id, pos_sku: w.pos_sku, name: w.name, producer: str(w.producer), vintage: str(w.vintage),
    country: str(w.country), region: str(w.region), grapes: w.grapes.join(", "), style: w.style,
    tasting_notes: str(w.tasting_notes), food_pairings: str(w.food_pairings), bottle_size_cl: str(w.bottle_size_cl),
    bottle_price_inc_vat: str(w.bottle_price_inc_vat), glass_price_inc_vat: str(w.glass_price_inc_vat),
    purchase_price_ex_vat: str(cost?.purchase_price_ex_vat), is_by_the_glass: w.is_by_the_glass, is_active: w.is_active,
    body: str(w.body), sweetness: str(w.sweetness), acidity: str(w.acidity),
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">{w.name}</h1>
          <p className="text-sm text-muted">
            Saldo: {w.stock_bottles_sealed} förseglade flaskor{Number(w.stock_open_cl) !== 0 ? ` och ${w.stock_open_cl} cl öppnat` : ""}
            {w.is_sold_out ? " · visas som slut i vinlistan" : ""}
          </p>
        </div>
        <form action={setActive}>
          <input type="hidden" name="wine_id" value={w.id} />
          <input type="hidden" name="active" value={String(!w.is_active)} />
          <Button type="submit" variant={w.is_active ? "danger" : "outline"}>{w.is_active ? "Inaktivera" : "Aktivera"}</Button>
        </form>
      </div>
      <div className="rounded-2xl bg-card p-4"><AddBottles wineId={w.id} /></div>
      <WineForm initial={initial} vatRate={await getVatRate()} isNew={false} />
    </div>
  );
}
