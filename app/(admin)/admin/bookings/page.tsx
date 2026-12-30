import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { addDays, formatDateSv, formatTime, isIsoDate, STATUS_SV, todayIn } from "@/lib/booking";
import { createClient } from "@/lib/supabase/server";
import { BookingActions } from "./booking-actions";
import { LiveRefresh } from "./live-refresh";
import { NewBooking } from "./new-booking";

export const metadata: Metadata = { title: "Bokningar" };

const STATUS_CLASS: Record<string, string> = {
  confirmed: "text-accent",
  seated: "text-ok",
  waitlist: "text-soft",
  no_show: "text-danger",
  cancelled: "text-faint line-through",
};

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const today = todayIn();
  const date = sp.date && isIsoDate(sp.date) ? sp.date : today;
  const supabase = await createClient();
  const [{ data: bookings, error }, { data: tables }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id,start_time,end_time,party_size,table_id,guest_name,guest_phone,notes,status")
      .eq("booking_date", date)
      .order("start_time")
      .order("created_at"),
    supabase.from("tables").select("id,name,capacity,zone,bookable_online").eq("is_active", true).order("sort_order").order("name"),
  ]);
  const tableName = new Map((tables ?? []).map((t) => [t.id, t.name]));
  const all = bookings ?? [];
  const active = all.filter((b) => b.status === "confirmed" || b.status === "seated");
  const waitlist = all.filter((b) => b.status === "waitlist");
  const closed = all.filter((b) => b.status === "cancelled" || b.status === "no_show");
  const guests = active.reduce((n, b) => n + b.party_size, 0);

  const row = (b: (typeof all)[number]) => (
    <li key={b.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <p className="text-[17px]">
          <span className="font-semibold">{formatTime(b.start_time)}</span>
          <span className="text-faint">–{formatTime(b.end_time)}</span>
          {" · "}<span className="font-semibold">{b.table_id ? tableName.get(b.table_id) ?? "Bord saknas" : "Inget bord"}</span>
          {" · "}{b.party_size} pers
        </p>
        <p>{b.guest_name}{b.guest_phone && <> · <a href={`tel:${b.guest_phone}`}>{b.guest_phone}</a></>}</p>
        {b.notes && <p className="text-sm text-muted">{b.notes}</p>}
        <p className={`text-sm font-medium ${STATUS_CLASS[b.status]}`}>{STATUS_SV[b.status]}</p>
      </div>
      <BookingActions id={b.id} status={b.status} tableId={b.table_id} party={b.party_size} tables={(tables ?? []).map(({ id, name, capacity }) => ({ id, name, capacity }))} />
    </li>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold first-letter:uppercase">{date === today ? "I kväll" : formatDateSv(date)}</h1>
          <p className="text-sm text-muted">{date === today && <span className="first-letter:uppercase">{formatDateSv(date)} · </span>}{active.length} bokningar · {guests} gäster · {waitlist.length} på väntelistan</p>
        </div>
        <LiveRefresh date={date} />
      </div>

      <nav className="flex flex-wrap items-center gap-2" aria-label="Välj dag">
        <Link href={`?date=${addDays(date, -1)}`} className="flex min-h-11 items-center rounded-full border border-line px-4 no-underline">← Föregående</Link>
        {date !== today && <Link href="/admin/bookings" className="flex min-h-11 items-center rounded-full border border-line px-4 no-underline">I kväll</Link>}
        <Link href={`?date=${addDays(date, 1)}`} className="flex min-h-11 items-center rounded-full border border-line px-4 no-underline">Nästa →</Link>
        <form method="get" className="flex items-center gap-2">
          <input type="date" name="date" defaultValue={date} aria-label="Datum" className="min-h-11 rounded-xl border border-line bg-card px-3" />
          <button type="submit" className="min-h-11 cursor-pointer rounded-full border border-line px-4">Visa</button>
        </form>
      </nav>

      {error && <p className="text-danger">Kunde inte hämta bokningarna: {error.message}. Använd papperslistan och försök igen om en stund.</p>}

      <NewBooking date={date} tables={(tables ?? []).map(({ id, name, capacity }) => ({ id, name, capacity }))} isToday={date === today} />

      <section className="flex flex-col gap-2" aria-labelledby="h-bokningar">
        <h2 id="h-bokningar" className="font-display text-2xl font-medium">Bokningar</h2>
        {active.length === 0 ? <p className="text-muted">Inga bokningar.</p> : <ul className="flex flex-col gap-2">{active.map(row)}</ul>}
      </section>

      {waitlist.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="h-vantelista">
          <h2 id="h-vantelista" className="font-display text-2xl font-medium">Väntelista</h2>
          <p className="text-sm text-muted">Ring gästen innan du ger ett bord. Inget mejl skickas automatiskt.</p>
          <ul className="flex flex-col gap-2">{waitlist.map(row)}</ul>
        </section>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="h-bord">
        <h2 id="h-bord" className="font-display text-2xl font-medium">Borden</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {(tables ?? []).map((t) => {
            const bs = active.filter((b) => b.table_id === t.id);
            return (
              <li key={t.id} className="rounded-xl border border-line p-3">
                <p className="font-semibold">{t.name} <span className="text-sm font-normal text-faint">{t.capacity} pl{t.zone === "outdoor" ? " · ute" : ""}{!t.bookable_online ? " · drop-in" : ""}</span></p>
                <p className="text-sm text-muted">{bs.length ? bs.map((b) => `${formatTime(b.start_time)}${b.status === "seated" ? " ✓" : ""}`).join(", ") : "Ledigt"}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {closed.length > 0 && (
        <details className="rounded-2xl border border-line p-4">
          <summary className="min-h-11 cursor-pointer content-center">Avbokade och uteblivna ({closed.length})</summary>
          <ul className="mt-3 flex flex-col gap-2">{closed.map(row)}</ul>
        </details>
      )}
    </div>
  );
}
