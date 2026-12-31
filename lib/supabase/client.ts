import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types/database";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Realtime måste få den inloggades token innan kanalen öppnas. Annars prenumererar
// webbläsaren som anon och RLS stoppar alla händelser för personalens tabeller.
export async function authRealtime(supabase: ReturnType<typeof createClient>) {
  const { data } = await supabase.auth.getSession();
  await supabase.realtime.setAuth(data.session?.access_token ?? null);
}
