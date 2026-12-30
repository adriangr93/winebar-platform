import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { accessFor, type Access } from "./access";

export type Staff = { userId: string; role: "admin" | "staff"; displayName: string; access: Access };

// Den inloggade personalen, eller null om ingen är inloggad eller profil saknas.
export async function getStaff(): Promise<Staff | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("staff_profiles")
    .select("role, is_active, display_name")
    .eq("user_id", user.id)
    .maybeSingle();
  const access = accessFor(profile);
  if (access === "none" || !profile) return null;
  return { userId: user.id, role: profile.role, displayName: profile.display_name, access };
}

export async function requireStaff(): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/admin/no-access");
  return staff;
}

export async function requireAdmin(): Promise<Staff> {
  const staff = await requireStaff();
  if (staff.role !== "admin") redirect("/admin/no-access");
  return staff;
}
