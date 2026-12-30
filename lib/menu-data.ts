import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import type { MenuWine } from "./menu";

// Aktiva viner för gästerna. RLS ger anon bara aktiva viner; inga saldon eller
// artikelnummer skickas vidare, bara is_sold_out.
export async function getMenuWines(): Promise<MenuWine[] | null> {
  try {
    const { data, error } = await createPublicClient()
      .from("wines")
      .select("id,name,producer,vintage,country,region,grapes,style,tasting_notes,glass_price_inc_vat,bottle_price_inc_vat,is_by_the_glass,is_sold_out,body,sweetness,acidity")
      .eq("is_active", true);
    if (error || !data) return null;
    return data.map((w) => ({
      id: w.id,
      name: w.name,
      producer: w.producer,
      vintage: w.vintage,
      country: w.country,
      region: w.region,
      grapes: w.grapes,
      style: w.style,
      tastingNotes: w.tasting_notes,
      glassPrice: w.glass_price_inc_vat,
      bottlePrice: w.bottle_price_inc_vat,
      isByTheGlass: w.is_by_the_glass,
      isSoldOut: w.is_sold_out ?? false,
      body: w.body,
      sweetness: w.sweetness,
      acidity: w.acidity,
    }));
  } catch {
    return null;
  }
}
