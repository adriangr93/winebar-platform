import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { formatChangeCl, formatStock, MOVEMENT_LABELS } from "@/lib/inventory";
import { formatPrice, STYLE_TITLES } from "@/lib/menu";
import { createClient } from "@/lib/supabase/server";
import { StockActions } from "../stock-actions";

export const metadata: Metadata = { title: "Lagerhistorik" };

const dateTime = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Historik för ett vin: de senaste 100 rörelserna, nyast först.
export default async function WineStockPage({ params }: PageProps<"/admin/inventory/[id]">) {
  const staff = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: w }, { data: moves, error }, { data: people }] = await Promise.all([
    supabase.from("wines").select("id,name,producer,vintage,pos_sku,style,bottle_size_cl,stock_bottles_sealed,stock_open_cl,is_active").eq("id", id).maybeSingle(),
    supabase.from("inventory_movements").select("id,created_at,movement_type,quantity_cl,unit_price_inc_vat,note,created_by,external_ref").eq("wine_id", id).order("created_at", { ascending: false }).limit(100),
    // Personal ser bara sin egen profil (RLS), ägaren ser alla namn.
    supabase.from("staff_profiles").select("user_id,display_name"),
  ]);
  if (!w) notFound();
  const names = new Map((people ?? []).map((p) => [p.user_id, p.user_id === staff.userId ? "Du" : p.display_name]));
  const size = Number(w.bottle_size_cl);
  const who = (m: { created_by: string | null; external_ref: string | null }) =>
    m.external_ref ? "Kassan" : m.created_by ? names.get(m.created_by) ?? "Personal" : "Systemet";

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/inventory" className="text-sm">← Lager</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">{w.name}{w.vintage ? ` ${w.vintage}` : ""}</h1>
          <p className="text-sm text-faint">{[STYLE_TITLES[w.style], w.producer, w.pos_sku, `${String(size).replace(".", ",")} cl`, w.is_active ? null : "Inaktivt"].filter(Boolean).join(" · ")}</p>
        </div>
        <p className="text-2xl font-semibold tabular-nums">{formatStock(w.stock_bottles_sealed, Number(w.stock_open_cl))}</p>
      </div>

      <div className="rounded-2xl border border-line bg-card p-4">
        <StockActions wine={{ id: w.id, name: w.name, bottleSizeCl: size, openCl: Number(w.stock_open_cl) }} />
      </div>

      <h2 className="font-display text-xl font-semibold">Historik</h2>
      {error && <p className="text-danger">Kunde inte hämta historiken: {error.message}</p>}
      {moves && moves.length === 0 && <p className="text-muted">Inga rörelser än.</p>}
      <ul aria-label="Historik" className="flex flex-col divide-y divide-line rounded-2xl border border-line">
        {(moves ?? []).map((m) => (
          <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <span className="flex flex-col">
              <span className="font-medium">{MOVEMENT_LABELS[m.movement_type]}</span>
              <span className="text-xs text-faint">
                {dateTime.format(new Date(m.created_at))} · {who(m)}
                {m.unit_price_inc_vat != null ? ` · ${formatPrice(Number(m.unit_price_inc_vat))}` : ""}
              </span>
              {m.note && <span className="text-sm text-muted">{m.note}</span>}
            </span>
            <span className={`tabular-nums ${Number(m.quantity_cl) < 0 ? "text-danger" : "text-ok"}`}>{formatChangeCl(Number(m.quantity_cl), size)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
