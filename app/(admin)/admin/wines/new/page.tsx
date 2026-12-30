import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getVatRate } from "../data";
import { EMPTY_WINE, WineForm } from "../wine-form";

export const metadata: Metadata = { title: "Nytt vin" };

export default async function NewWinePage() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-semibold">Nytt vin</h1>
      <WineForm initial={EMPTY_WINE} vatRate={await getVatRate()} isNew />
    </div>
  );
}
