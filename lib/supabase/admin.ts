import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { SUPABASE_URL } from "./env";

// Servicerollen går förbi RLS. Bara för kassans webhook och serverjobb.
// Importeras aldrig i klientkod (server-only stoppar det vid bygget).
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY saknas");
  return createClient<Database>(SUPABASE_URL, key, { auth: { persistSession: false } });
}
