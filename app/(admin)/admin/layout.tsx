import Link from "next/link";
import { getStaff } from "@/lib/auth";
import { signOut } from "@/app/login/actions";

// Kräver inloggning (proxy.ts). Varje sida kontrollerar sin roll med requireStaff/requireAdmin.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const staff = await getStaff();
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <nav className="flex flex-wrap items-center gap-4 text-[15px]">
          <span className="font-display text-xl font-semibold text-fg">Vinbaren</span>
          {staff?.role === "admin" && <Link href="/admin/dashboard">Översikt</Link>}
          {staff && <Link href="/admin/bookings">Bokningar</Link>}
          {staff && <Link href="/admin/inventory">Lager</Link>}
          {staff?.role === "admin" && <Link href="/admin/wines">Vinregister</Link>}
          <Link href="/menu">Vinlistan</Link>
        </nav>
        <form action={signOut} className="flex items-center gap-3 text-sm text-muted">
          {staff && <span>{staff.displayName}</span>}
          <button type="submit" className="min-h-11 cursor-pointer text-accent">Logga ut</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6">{children}</main>
    </div>
  );
}
