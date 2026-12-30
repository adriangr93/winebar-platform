"use server";

import { revalidatePath } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export type CancelState = { done?: boolean; message?: string };

// Avbokning sker bara här (knappen), aldrig när länken öppnas: mejlprogram förhandsladdar länkar.
export async function cancelBooking(_prev: CancelState, fd: FormData): Promise<CancelState> {
  const token = String(fd.get("token") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { message: "Ogiltig länk." };
  const { data, error } = await createPublicClient().rpc("cancel_booking_by_token", { p_token: token });
  if (error) {
    console.error("cancel_booking_by_token:", error);
    return { message: "Avbokningen gick inte igenom. Ring oss gärna." };
  }
  if (!data) return { message: "Bokningen kan inte avbokas längre. Ring oss om något har ändrats." };
  revalidatePath(`/book/cancel/${token}`);
  return { done: true };
}
