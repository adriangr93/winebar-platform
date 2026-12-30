// Ren behörighetslogik, delad mellan server och tester.
export type Access = "none" | "staff" | "admin";

export function accessFor(profile: { role: "admin" | "staff"; is_active: boolean } | null): Access {
  if (!profile || !profile.is_active) return "none";
  return profile.role;
}

// Sidor som bara ägaren (admin) får öppna. Övriga /admin-sidor räcker staff för.
const ADMIN_ONLY = ["/admin/wines", "/admin/dashboard", "/admin/settings"];

export function canOpen(path: string, access: Access): boolean {
  if (access === "none") return false;
  if (ADMIN_ONLY.some((p) => path === p || path.startsWith(p + "/"))) return access === "admin";
  return true;
}
