import type { Metadata } from "next";
import { getMenuWines } from "@/lib/menu-data";
import { Guide } from "./guide";

export const metadata: Metadata = { title: "Hjälp mig välja" };
export const revalidate = 60;

export default async function GuidePage() {
  const wines = await getMenuWines();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 pb-10 pt-6">
      {wines === null ? <p className="text-muted">Guiden går inte att visa just nu. Fråga gärna personalen.</p> : <Guide wines={wines} />}
    </main>
  );
}
