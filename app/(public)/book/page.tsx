import type { Metadata } from "next";
import Link from "next/link";
import { addDays, formatDateSv, isIsoDate, todayIn, venuePhone } from "@/lib/booking";
import { createPublicClient } from "@/lib/supabase/public";
import { BookingForm } from "./booking-form";

export const metadata: Metadata = { title: "Boka bord" };
export const dynamic = "force-dynamic";

// Serverns klocka när formuläret visas, för spamskyddet (dynamisk sida, renderas per besök).
const serverNow = () => Date.now();

type Search = { date?: string; party?: string; zone?: string; time?: string };

export default async function BookPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = createPublicClient();
  const { data: s } = await supabase
    .from("venue_settings")
    .select("max_party_size,booking_horizon_days,outdoor_season_start,outdoor_season_end,timezone")
    .single();
  const today = todayIn(s?.timezone);
  const maxDate = addDays(today, s?.booking_horizon_days ?? 60);
  const maxParty = s?.max_party_size ?? 8;

  const date = sp.date && isIsoDate(sp.date) && sp.date >= today && sp.date <= maxDate ? sp.date : today;
  const party = Math.min(Math.max(Number.parseInt(sp.party ?? "2", 10) || 2, 1), maxParty);
  const outdoorOpen = !!s?.outdoor_season_start && !!s?.outdoor_season_end && date >= s.outdoor_season_start && date <= s.outdoor_season_end;
  const zone = sp.zone === "outdoor" && outdoorOpen ? "outdoor" : sp.zone === "indoor" ? "indoor" : "";

  const { data: slots, error } = await supabase.rpc("available_slots", { p_date: date, p_party_size: party, p_zone: zone || undefined });
  const chosen = sp.time && slots?.find((x) => x.start_time.slice(0, 5) === sp.time);
  const q = (extra: Record<string, string>) => `?${new URLSearchParams({ date, party: String(party), ...(zone ? { zone } : {}), ...extra })}`;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 pb-10 pt-7">
      <header className="flex flex-col gap-1.5">
        <p className="text-[13px] uppercase tracking-[0.12em] text-faint">Kyrkogatan 25 · Vinbar</p>
        <h1 className="font-display text-[40px] font-semibold leading-none">Boka bord</h1>
        <p className="text-[15px] leading-relaxed text-muted">Sittningen är två timmar. Vi har alltid några bord för dig som kommer förbi utan bokning.</p>
      </header>

      <form method="get" className="grid grid-cols-2 gap-3 rounded-2xl bg-card p-4">
        <label className="col-span-2 flex flex-col gap-1.5 text-sm font-medium text-muted">
          Datum
          <input type="date" name="date" defaultValue={date} min={today} max={maxDate} className="min-h-11 rounded-xl border border-line bg-bg px-3 text-[15px] text-fg" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
          Antal
          <select name="party" defaultValue={party} className="min-h-11 rounded-xl border border-line bg-bg px-3 text-[15px] text-fg">
            {Array.from({ length: maxParty }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "person" : "personer"}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
          Önskemål om plats
          <select name="zone" defaultValue={zone} className="min-h-11 rounded-xl border border-line bg-bg px-3 text-[15px] text-fg">
            <option value="">Valfri</option>
            <option value="indoor">Inne</option>
            {outdoorOpen && <option value="outdoor">Ute</option>}
          </select>
        </label>
        <button type="submit" className="col-span-2 min-h-11 cursor-pointer rounded-full border border-line font-medium text-fg">Visa lediga tider</button>
      </form>

      <section className="flex flex-col gap-3" aria-labelledby="tider">
        <h2 id="tider" className="font-display text-2xl font-medium first-letter:uppercase">{formatDateSv(date)}</h2>
        {error ? (
          <p className="rounded-2xl bg-card p-4 text-muted">{error.code === "22023" ? error.message : "Tiderna går inte att visa just nu. Ring oss gärna."}</p>
        ) : !slots || slots.length === 0 ? (
          <p className="rounded-2xl bg-card p-4 text-muted">{date === today ? "Inga fler tider i kväll." : "Vi har stängt den dagen. Vi har öppet tisdag till lördag."}</p>
        ) : (
          <>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Tider">
              {slots.map((x) => {
                const t = x.start_time.slice(0, 5);
                const on = chosen && chosen.start_time === x.start_time;
                return (
                  <li key={t}>
                    <Link
                      href={q({ time: t }) + "#detaljer"}
                      scroll={false}
                      aria-current={on ? "true" : undefined}
                      className={`flex min-h-12 flex-col items-center justify-center rounded-xl border text-[15px] no-underline ${on ? "border-accent bg-accent text-bg hover:text-bg" : x.available ? "border-line text-fg hover:text-fg" : "border-dashed border-line text-faint hover:text-muted"}`}
                    >
                      <span className={`font-semibold ${on ? "text-bg" : ""}`}>{t}</span>
                      {!x.available && <span className="text-[11px]">väntelista</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {!slots.some((x) => x.available) && <p className="text-sm text-muted">Allt är fullbokat. Välj en tid för att ställa dig på väntelistan, eller kom förbi och fråga.</p>}
          </>
        )}
      </section>

      {chosen && (
        <section id="detaljer" className="scroll-mt-4">
          <BookingForm
            key={`${date}-${chosen.start_time}-${party}`}
            date={date}
            time={chosen.start_time.slice(0, 5)}
            party={party}
            zone={zone}
            waitlist={!chosen.available}
            startedAt={serverNow()}
            phone={venuePhone()}
            summary={`${formatDateSv(date)} kl. ${chosen.start_time.slice(0, 5)}, ${party} ${party === 1 ? "person" : "personer"}`}
          />
        </section>
      )}
      <p className="text-sm text-faint">
        Större sällskap än {maxParty}? Ring oss så ordnar vi det{venuePhone() ? <>: <a href={`tel:${venuePhone()}`}>{venuePhone()}</a></> : "."}
      </p>
    </main>
  );
}
