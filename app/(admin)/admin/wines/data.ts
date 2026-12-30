import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getVatRate(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("venue_settings").select("vat_rate").eq("id", 1).single();
  return data?.vat_rate ?? 0.25;
}
