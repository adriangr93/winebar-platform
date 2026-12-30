import type { Metadata } from "next";
import Link from "next/link";
import { formatDateSv, formatTime } from "@/lib/booking";
import { createPublicClient } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Tack för din bokning" };
export const dynamic = "force-dynamic";

type Info = { booking_date: string; start_time: string; party_size: number; status: string };

export default async function BookingDone({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const uuid = t && /^[0-9a-f-]{36}$/i.test(t) ? t : null;
  const info = uuid ? ((await createPublicClient().rpc("get_booking_by_token", { p_token: uuid })).data as Info | null) : null;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 pb-10 pt-7">
      {!info ? (
        <>
          <h1 className="font-display text-[34px] font-semibold leading-tight">Bokningen hittades inte</h1>
          <p className="text-muted">Kolla mejlet med bekräftelsen, eller ring oss.</p>
        </>
      ) : (
        <>
          <h1 className="font-display text-[34px] font-semibold leading-tight">
            {info.status === "waitlist" ? "Du står på väntelistan" : "Ditt bord är bokat"}
          </h1>
          <div className="rounded-2xl border border-line bg-card p-4 text-[17px]">
            <p className="font-semibold first-letter:uppercase">{formatDateSv(info.booking_date)} kl. {formatTime(info.start_time)}</p>
            <p className="text-muted">{info.party_size} {info.party_size === 1 ? "person" : "personer"}</p>
          </div>
          <p className="text-muted">
            {info.status === "waitlist"
              ? "Just nu finns inget bord ledigt den tiden. Vi hör av oss om ett bord blir ledigt."
              : "Välkommen! Vi har skickat en bekräftelse till din e-post med en länk om du behöver avboka."}
          </p>
          <Link href={`/book/cancel/${uuid}`} className="text-sm">{info.status === "waitlist" ? "Lämna väntelistan" : "Avboka"}</Link>
        </>
      )}
      <Link href="/menu">Till vinlistan</Link>
    </main>
  );
}
