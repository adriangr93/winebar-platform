import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { formatStock } from "@/lib/inventory";
import { STYLE_ORDER, STYLE_TITLES } from "@/lib/menu";
import { createClient } from "@/lib/supabase/server";
import { DeliveryForm } from "./delivery-form";

export const metadata: Metadata = { title: "Leverans" };

export default async function DeliveryPage() {
  await requireStaff();
  const supabase = await createClient();
  const { data: wines, error } = await supabase
    .from("wines")
    .select("id,name,vintage,producer,pos_sku,style,stock_bottles_sealed,stock_open_cl")
    .eq("is_active", true)
    .order("name");
  const rows = (wines ?? [])
    .sort((a, b) => STYLE_ORDER.indexOf(a.style) - STYLE_ORDER.indexOf(b.style) || a.name.localeCompare(b.name, "sv"))
    .map((w) => ({
      id: w.id,
      name: `${w.name}${w.vintage ? ` ${w.vintage}` : ""}`,
      meta: [STYLE_TITLES[w.style], w.producer, w.pos_sku].filter(Boolean).join(" · "),
      stock: formatStock(w.stock_bottles_sealed, Number(w.stock_open_cl)),
    }));

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/inventory" className="text-sm">← Lager</Link>
      <div>
        <h1 className="font-display text-3xl font-semibold">Leverans med flera viner</h1>
        <p className="text-muted">Fyll i antal flaskor för de viner som kom. Allt sparas på en gång. Nya viner läggs upp i vinregistret först.</p>
      </div>
      {error && <p className="text-danger">Kunde inte hämta vinerna: {error.message}</p>}
      <DeliveryForm wines={rows} />
    </div>
  );
}
