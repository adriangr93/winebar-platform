import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import type { ExistingWine } from "@/lib/import";
import { createClient } from "@/lib/supabase/server";
import { Importer } from "./importer";

export const metadata: Metadata = { title: "Importera viner" };

export default async function ImportPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: wines }, { data: costs }] = await Promise.all([
    supabase.from("wines").select("id,pos_sku,name,producer,vintage,country,region,grapes,style,tasting_notes,food_pairings,bottle_size_cl,bottle_price_inc_vat,glass_price_inc_vat,is_active,is_by_the_glass,body,sweetness,acidity"),
    supabase.from("wine_costs").select("wine_id,purchase_price_ex_vat"),
  ]);
  const costById = new Map((costs ?? []).map((c) => [c.wine_id, c.purchase_price_ex_vat]));
  const existing: Record<string, ExistingWine> = {};
  for (const { id, pos_sku, ...rest } of wines ?? []) existing[pos_sku] = { ...rest, purchase_price_ex_vat: costById.get(id) ?? null };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-semibold">Importera viner</h1>
      <p className="max-w-2xl text-muted">
        Ladda upp leverantörens prislista eller ditt eget kalkylark. Första raden ska vara rubriker. Inget sparas förrän du har sett förhandsvisningen och tryckt på Spara.
      </p>
      <Importer existing={existing} />
    </div>
  );
}
