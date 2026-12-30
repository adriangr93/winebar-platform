import type { Metadata } from "next";
import Link from "next/link";
import { formatDateSv, formatTime, STATUS_SV } from "@/lib/booking";
import { createPublicClient } from "@/lib/supabase/public";
import { CancelForm } from "./cancel-form";

export const metadata: Metadata = { title: "Avboka", robots: { index: false } };
export const dynamic = "force-dynamic";

type Info = { booking_date: string; start_time: string; party_size: number; status: keyof typeof STATUS_SV };

export default async function CancelPage({ params }: PageProps<"/book/cancel/[token]">) {
  const { token } = await params;
  const valid = /^[0-9a-f-]{36}$/i.test(token);
  const info = valid ? ((await createPublicClient().rpc("get_booking_by_token", { p_token: token })).data as Info | null) : null;
  const cancellable = info && (info.status === "confirmed" || info.status === "waitlist");

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 pb-10 pt-7">
      <h1 className="font-display text-[34px] font-semibold leading-tight">{info?.status === "waitlist" ? "Lämna väntelistan" : "Avboka"}</h1>
      {!info ? (
        <p className="text-muted">Vi hittar ingen bokning för den här länken. Ring oss om du behöver hjälp.</p>
      ) : (
        <>
          <div className="rounded-2xl border border-line bg-card p-4 text-[17px]">
            <p className="font-semibold first-letter:uppercase">{formatDateSv(info.booking_date)} kl. {formatTime(info.start_time)}</p>
            <p className="text-muted">{info.party_size} {info.party_size === 1 ? "person" : "personer"} · {STATUS_SV[info.status]}</p>
          </div>
          {cancellable ? (
            <CancelForm token={token} label={info.status === "waitlist" ? "Ja, ta bort mig från väntelistan" : "Ja, avboka bordet"} />
          ) : info.status === "cancelled" ? (
            <p className="text-muted">Bokningen är avbokad.</p>
          ) : (
            <p className="text-muted">Den här bokningen kan inte avbokas här. Ring oss om något har ändrats.</p>
          )}
        </>
      )}
      <Link href="/book">Boka ett nytt bord</Link>
    </main>
  );
}
