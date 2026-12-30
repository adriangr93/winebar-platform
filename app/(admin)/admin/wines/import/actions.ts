"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { mapRpcError, type ImportRow } from "@/lib/import";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/types/database";

export type ImportResult = { ok: true; created: number; updated: number } | { ok: false; error: string };

// Raderna är redan validerade i webbläsaren. Databasen (import_wines) kontrollerar
// behörighet, constraints och gränsen 500 rader igen, och sparar allt eller inget.
export async function importWines(rows: ImportRow[], sheetRows: number[] = []): Promise<ImportResult> {
  await requireAdmin();
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, error: "Inga rader att spara." };
  if (rows.length > 500) return { ok: false, error: "Högst 500 viner per import." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_wines", { p_rows: rows as unknown as Json });
  if (error) return { ok: false, error: mapRpcError(error.message, sheetRows) };
  const res = data as { created: number; updated: number };
  revalidatePath("/menu");
  revalidatePath("/menu/guide");
  revalidatePath("/admin/wines");
  return { ok: true, created: res.created, updated: res.updated };
}
