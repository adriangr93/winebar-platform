"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseWineForm } from "@/lib/wines";

export type SaveState = { errors?: Record<string, string>; message?: string };

function refresh() {
  revalidatePath("/menu");
  revalidatePath("/menu/guide");
  revalidatePath("/admin/wines");
}

export async function saveWine(_prev: SaveState, formData: FormData): Promise<SaveState> {
  await requireAdmin();
  const parsed = parseWineForm(formData);
  if (!parsed.success) return { errors: parsed.errors, message: "Rätta de markerade fälten." };

  const { purchase_price_ex_vat, initial_bottles, ...wine } = parsed.data;
  const id = String(formData.get("id") ?? "") || null;
  const supabase = await createClient();

  const res = id
    ? await supabase.from("wines").update(wine).eq("id", id).select("id").single()
    : await supabase.from("wines").insert(wine).select("id").single();
  if (res.error) {
    if (res.error.code === "23505") return { errors: { pos_sku: "Artikelnumret finns redan" }, message: "Rätta de markerade fälten." };
    return { message: `Kunde inte spara: ${res.error.message}` };
  }
  const wineId = res.data.id;

  const cost = purchase_price_ex_vat == null
    ? await supabase.from("wine_costs").delete().eq("wine_id", wineId)
    : await supabase.from("wine_costs").upsert({ wine_id: wineId, purchase_price_ex_vat });
  if (cost.error) return { message: `Vinet sparades men inte inköpspriset: ${cost.error.message}` };

  if (!id && initial_bottles > 0) {
    const { error } = await supabase.rpc("record_stock_movement", {
      p_wine_id: wineId, p_type: "restock", p_bottles: initial_bottles, p_cl: 0, p_note: "Startsaldo",
    });
    if (error) return { message: `Vinet sparades men inte saldot: ${error.message}` };
  }

  refresh();
  redirect("/admin/wines");
}

export type BottlesState = { error?: string; ok?: string };

export async function addBottles(_prev: BottlesState, formData: FormData): Promise<BottlesState> {
  await requireAdmin();
  const wineId = String(formData.get("wine_id") ?? "");
  const n = Number(formData.get("bottles"));
  if (!Number.isInteger(n) || n < 1 || n > 1000) return { error: "Ange antal flaskor (1–1000)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_stock_movement", {
    p_wine_id: wineId, p_type: "restock", p_bottles: n, p_cl: 0, p_note: "Inleverans",
  });
  if (error) return { error: `Kunde inte lägga till: ${error.message}` };
  refresh();
  revalidatePath(`/admin/wines/${wineId}`);
  return { ok: `${n} ${n === 1 ? "flaska" : "flaskor"} tillagda.` };
}

export async function setActive(formData: FormData) {
  await requireAdmin();
  const wineId = String(formData.get("wine_id") ?? "");
  const active = formData.get("active") === "true";
  const supabase = await createClient();
  await supabase.from("wines").update({ is_active: active }).eq("id", wineId);
  refresh();
  revalidatePath(`/admin/wines/${wineId}`);
}
