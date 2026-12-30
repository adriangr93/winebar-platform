"use server";

import { redirect } from "next/navigation";
import { isLikelyBot, parseBookingForm, type BookingErrors } from "@/lib/booking";
import { sendBookingEmail, type MailBooking } from "@/lib/email";
import { createPublicClient } from "@/lib/supabase/public";

export type BookState = { errors?: BookingErrors; message?: string };

export async function book(_prev: BookState, fd: FormData): Promise<BookState> {
  if (isLikelyBot({ honeypot: String(fd.get("website") ?? ""), startedAt: Number(fd.get("started_at")), now: Date.now() })) {
    return { message: "Det gick för snabbt. Vänta några sekunder och försök igen." };
  }
  const parsed = parseBookingForm(fd);
  if (!parsed.success) return { errors: parsed.errors };
  const b = parsed.data;

  const supabase = createPublicClient();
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
    if (error.code === "22023") return { message: error.message };
    console.error("create_booking:", error);
    return { message: "Bokningen gick inte igenom. Försök igen, eller ring oss." };
  }

  const booking = data as unknown as MailBooking;
  // Bokningen är sparad. Mejlet är ett försök efteråt och kastar aldrig.
  await sendBookingEmail(booking, b.email);
  redirect(`/book/klar?t=${encodeURIComponent(booking.cancel_token)}`);
}
