import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";

export default async function AdminHome() {
  const staff = await requireStaff();
  redirect(staff.role === "admin" ? "/admin/dashboard" : "/admin/bookings");
}
