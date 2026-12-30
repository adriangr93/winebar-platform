"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { nowTimeIn, parseStaffBookingForm, type StaffBookingInput } from "@/lib/booking";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; message: string };
type Status = "seated" | "no_show" | "cancelled" | "confirmed";

const uuid = /^[0-9a-f-]{36}$/i;

function fail(error: { code?: string; message: string }): ActionResult {
  if (error.code === "23P01") return { ok: false, message: "Bordet är upptaget då. Välj ett annat bord." };
  if (error.code === "22023") return { ok: false, message: error.message };
  console.error("bokning (personal):", error);
  return { ok: false, message: "Det gick inte att spara. Försök igen." };
}

export async function setStatus(id: string, status: Status): Promise<ActionResult> {
  await requireStaff();
  if (!uuid.test(id) || !["seated", "no_show", "cancelled", "confirmed"].includes(status)) return { ok: false, message: "Ogiltig ändring." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("bookings").update({ status }, { count: "exact" }).eq("id", id);
  if (error) return fail(error);
  if (!count) return { ok: false, message: "Bokningen hittades inte." };
  revalidatePath("/admin/bookings");
  return { ok: true };
}

// Flytta till ett annat bord, eller ge en gäst på väntelistan ett bord.
export async function moveTable(id: string, tableId: string): Promise<ActionResult> {
  await requireStaff();
  if (!uuid.test(id) || !uuid.test(tableId)) return { ok: false, message: "Välj ett bord." };
  const supabase = await createClient();
  const { data: b } = await supabase.from("bookings").select("status").eq("id", id).maybeSingle();
  if (!b) return { ok: false, message: "Bokningen hittades inte." };
  const { error } = await supabase
    .from("bookings")
    .update({ table_id: tableId, ...(b.status === "waitlist" ? { status: "confirmed" as const } : {}) })
    .eq("id", id);
  if (error) return fail(error);
  revalidatePath("/admin/bookings");
  return { ok: true };
}

export type StaffBookState = { ok?: boolean; savedAt?: number; errors?: Partial<Record<keyof StaffBookingInput, string>>; message?: string };

export async function staffBook(_prev: StaffBookState, fd: FormData): Promise<StaffBookState> {
  await requireStaff();
  const parsed = parseStaffBookingForm(fd, nowTimeIn());
  if (!parsed.success) return { errors: parsed.errors };
  const b = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_create_booking", {
    p_date: b.date,
    p_start_time: b.time,
    p_party_size: b.party,
    p_guest_name: b.name,
    p_guest_email: b.email ?? undefined,
    p_guest_phone: b.phone ?? undefined,
    p_notes: b.notes ?? undefined,
    p_table_id: b.table_id ?? undefined,
    p_status: b.status,
  });
  if (error) {
    const r = fail(error);
    return { message: r.ok ? undefined : r.message };
  }
  revalidatePath("/admin/bookings");
  return { ok: true, savedAt: Date.now() };
}
