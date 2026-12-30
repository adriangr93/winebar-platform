"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { book, type BookState } from "./actions";

type Props = { date: string; time: string; party: number; zone: string; waitlist: boolean; summary: string };

export function BookingForm({ date, time, party, zone, waitlist, summary }: Props) {
  const [state, action, pending] = useActionState<BookState, FormData>(book, {});
  // Tidpunkten när formuläret visades, för spamskyddet.
  const [startedAt] = useState(() => Date.now());
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-4" noValidate>
      <p className="text-[15px]">
        <span className="block font-semibold first-letter:uppercase">{summary}</span>
        {waitlist && <span className="block text-sm text-accent">Fullt just nu. Du ställer dig på väntelistan och vi hör av oss om ett bord blir ledigt.</span>}
      </p>
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="time" value={time} />
      <input type="hidden" name="party" value={party} />
      <input type="hidden" name="zone" value={zone} />
      <input type="hidden" name="started_at" value={startedAt} />
      {/* Dolt fält: människor ser det inte, robotar fyller i det. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Lämna tomt</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <Field label="Namn" htmlFor="name" error={e.name}><Input id="name" name="name" autoComplete="name" required /></Field>
      <Field label="E-post" htmlFor="email" error={e.email} hint="Bekräftelsen och avbokningslänken skickas hit">
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
      </Field>
      <Field label="Telefon" htmlFor="phone" error={e.phone}><Input id="phone" name="phone" type="tel" autoComplete="tel" required /></Field>
      <Field label="Önskemål (valfritt)" htmlFor="notes" error={e.notes} hint="Allergier, barnstol, något att fira">
        <Textarea id="notes" name="notes" maxLength={500} />
      </Field>
      {(e.date || e.time || e.party || e.zone) && <p className="text-sm text-danger" role="alert">{e.date ?? e.time ?? e.party ?? e.zone}</p>}
      {state.message && <p className="text-sm text-danger" role="alert">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Bokar…" : waitlist ? "Ställ mig på väntelistan" : "Boka bordet"}</Button>
      <p className="text-xs leading-relaxed text-faint">
        Vi sparar namn, e-post, telefon och önskemål för att hantera din bokning och tar bort dem senast 90 dagar efter besöket.{" "}
        <a href="/integritet">Så hanterar vi dina uppgifter</a>
      </p>
    </form>
  );
}
