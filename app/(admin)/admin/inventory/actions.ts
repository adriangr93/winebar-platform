"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { ACTION_TITLES, parseCountRows, parseDeliveryForm, parseMovementForm, varianceCl } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/server";

export type MovementState = { error?: string; ok?: string; stamp?: number };

function refresh(wineId?: string) {
  revalidatePath("/menu");
  revalidatePath("/menu/guide");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/wines");
  if (wineId) {
    revalidatePath(`/admin/inventory/${wineId}`);
    revalidatePath(`/admin/wines/${wineId}`);
  }
}

function dbError(error: { code?: string; message: string }, context: string): string {
  // Förseglat saldo får inte bli negativt (check-villkor på wines).
  if (error.code === "23514") return "Det finns inte så många förseglade flaskor. Kontrollera saldot eller dra av öppnat i cl.";
  if (error.code === "22023") return error.message;
  if (error.code === "42501") return "Du har inte behörighet att ändra lagret.";
  console.error(`${context}:`, error);
  return "Det gick inte att spara. Försök igen.";
}

// Panelen per vin: inleverans, svinn, provning och justering.
export async function recordMovement(_prev: MovementState, fd: FormData): Promise<MovementState> {
  await requireStaff();
  const parsed = parseMovementForm(fd);
  if (!parsed.success) return { error: parsed.error };
  const { wineId, type, bottles, cl, note } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_stock_movement", {
    p_wine_id: wineId, p_type: type, p_bottles: bottles, p_cl: cl, ...(note ? { p_note: note } : {}),
  });
  if (error) return { error: dbError(error, "lagerrörelse") };
  refresh(wineId);
  return { ok: `${ACTION_TITLES[type]} sparad.`, stamp: Date.now() };
}

export type DeliveryState = { error?: string; ok?: string; stamp?: number };

// Leverans med flera viner, sparas i en transaktion.
export async function recordDelivery(_prev: DeliveryState, fd: FormData): Promise<DeliveryState> {
  await requireStaff();
  const parsed = parseDeliveryForm(fd);
  if (!parsed.success) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_delivery", {
    p_rows: parsed.data.rows, ...(parsed.data.note ? { p_note: parsed.data.note } : {}),
  });
  if (error) return { error: dbError(error, "leverans") };
  refresh();
  const bottles = parsed.data.rows.reduce((s, r) => s + r.bottles, 0);
  return { ok: `Leveransen sparad: ${bottles} flaskor av ${data} ${data === 1 ? "vin" : "viner"}.`, stamp: Date.now() };
}

export type CountResultRow = { wineId: string; name: string; varianceCl: number; bottleSizeCl: number };
export type CountResult = { ok: true; count: number; rows: CountResultRow[] } | { ok: false; message: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Månadsinventering. Bara de ifyllda raderna skickas, övriga viner lämnas orörda.
export async function submitCount(countDate: string, rawRows: unknown): Promise<CountResult> {
  await requireStaff();
  if (!DATE.test(countDate)) return { ok: false, message: "Ogiltigt datum." };
  const parsed = parseCountRows(rawRows);
  if (!parsed.success) return { ok: false, message: parsed.error };
  const rows = parsed.data;

  const supabase = await createClient();
  // Saldot strax före inventeringen, för att visa avvikelsen i flaskor/cl även för personal.
  const { data: before, error: readErr } = await supabase
    .from("wines")
    .select("id,name,bottle_size_cl,stock_bottles_sealed,stock_open_cl")
    .in("id", rows.map((r) => r.wine_id));
  if (readErr) return { ok: false, message: dbError(readErr, "inventering (läsa)") };

  const { data: n, error } = await supabase.rpc("submit_inventory_count", { p_count_date: countDate, p_rows: rows });
  if (error) return { ok: false, message: dbError(error, "inventering") };

  const byId = new Map((before ?? []).map((w) => [w.id, w]));
  const result: CountResultRow[] = rows.flatMap((r) => {
    const w = byId.get(r.wine_id);
    if (!w) return [];
    const size = Number(w.bottle_size_cl);
    return [{
      wineId: w.id,
      name: w.name,
      bottleSizeCl: size,
      varianceCl: varianceCl({ bottles: w.stock_bottles_sealed, openCl: Number(w.stock_open_cl) }, { bottles: r.counted_bottles, openCl: r.counted_open_cl }, size),
    }];
  });
  refresh();
  revalidatePath("/admin/inventory/count");
  return { ok: true, count: n ?? rows.length, rows: result };
}
