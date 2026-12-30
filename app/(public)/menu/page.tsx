import type { Metadata } from "next";
import Link from "next/link";
import { getMenuWines } from "@/lib/menu-data";
import { MenuList } from "./menu-list";

export const metadata: Metadata = { title: "Vinlistan" };
// Sidan byggs om högst en gång i minuten, och direkt när vinregistret ändras.
export const revalidate = 60;

export default async function MenuPage() {
  const wines = await getMenuWines();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 pb-10 pt-7">
      <header className="flex flex-col gap-1.5">
        <p className="text-[13px] uppercase tracking-[0.12em] text-faint">Kyrkogatan 25 · Vinbar</p>
        <h1 className="font-display text-[40px] font-semibold leading-none">Vinlistan</h1>
        <p className="text-[15px] leading-relaxed text-muted">Glas 15 cl · provglas 7,5 cl på allt som serveras på glas.</p>
      </header>
      <Link
        href="/menu/guide"
        className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-line bg-raised px-4 py-3.5 text-fg no-underline hover:text-fg"
      >
        <span className="flex flex-col gap-0.5">
          <span className="text-base font-semibold">Hjälp mig välja</span>
          <span className="text-[13px] text-muted">Tre snabba frågor, sen får du förslag</span>
        </span>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </Link>
      {wines === null ? (
        <p className="rounded-2xl bg-card p-4 text-muted">Vinlistan går inte att visa just nu. Fråga gärna personalen.</p>
      ) : (
        <MenuList wines={wines} />
      )}
    </main>
  );
}
