"use server";

import { redirect } from "next/navigation";
import { isLikelyBot, parseBookingForm, type BookingErrors } from "@/lib/booking";
import { sendBookingEmail, type MailBooking } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

export type BookValues = { name: string; email: string; phone: string; notes: string };
export type BookState = { errors?: BookingErrors; message?: string; values?: BookValues };

export async function book(_prev: BookState, fd: FormData): Promise<BookState> {
  // Det gästen skrev skickas tillbaka, så att ett fel inte tömmer formuläret.
  const values: BookValues = {
    name: String(fd.get("name") ?? ""),
    email: String(fd.get("email") ?? ""),
    phone: String(fd.get("phone") ?? ""),
    notes: String(fd.get("notes") ?? ""),
  };
  if (isLikelyBot({ honeypot: String(fd.get("website") ?? ""), startedAt: Number(fd.get("started_at")), now: Date.now() })) {
    return { values, message: "Det gick för snabbt. Vänta några sekunder och försök igen." };
  }
  const parsed = parseBookingForm(fd);
  if (!parsed.success) return { values, errors: parsed.errors };
  const b = parsed.data;

  // create_booking får bara anropas av servern, så att spamskyddet ovan inte kan kringgås.
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_date: b.date,
    p_start_time: b.time,
    p_party_size: b.party,
    p_guest_name: b.name,
    p_guest_email: b.email,
    p_guest_phone: b.phone,
    p_notes: b.notes ?? undefined,
    p_preferred_zone: b.zone ?? undefined,
  });
  if (error) {
    // Databasens regler (stängt, passerad tid, för stort sällskap, max två per dag) har svenska texter.
    if (error.code === "22023") return { values, message: error.message };
    console.error("create_booking:", error);
    return { values, message: "Bokningen gick inte igenom. Försök igen, eller ring oss." };
  }

  const booking = data as unknown as MailBooking;
  // Bokningen är sparad. Mejlet är ett försök efteråt och kastar aldrig.
  const mail = await sendBookingEmail(booking, b.email);
  redirect(`/book/klar?t=${encodeURIComponent(booking.cancel_token)}${mail.sent ? "" : "&m=0"}`);
}
