import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";

export default async function AdminHome() {
  const staff = await requireStaff();
  // Till bokningsdelen finns är vinregistret enda adminsidan.
  redirect(staff.role === "admin" ? "/admin/wines" : "/admin/no-access");
}
