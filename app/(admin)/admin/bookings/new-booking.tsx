"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { staffBook, type StaffBookState } from "./actions";

type Table = { id: string; name: string; capacity: number };

export function NewBooking({ date, tables, isToday }: { date: string; tables: Table[]; isToday: boolean }) {
  const [state, action, pending] = useActionState<StaffBookState, FormData>(staffBook, {});
  return (
    <details className="rounded-2xl border border-line bg-card p-4" open={!!state.errors || !!state.message}>
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Ny bokning eller walk-in</summary>
      {/* Ny key efter en sparad bokning ger ett tomt formulär. */}
      <BookingFields key={state.savedAt ?? 0} state={state} action={action} pending={pending} date={date} tables={tables} isToday={isToday} />
    </details>
  );
}

function BookingFields({ state, action, pending, date, tables, isToday }: { state: StaffBookState; action: (fd: FormData) => void; pending: boolean; date: string; tables: Table[]; isToday: boolean }) {
  const [walkIn, setWalkIn] = useState(false);
  const e = state.errors ?? {};
  const v = state.values ?? {};
  return (
      <form action={action} className="mt-3 grid gap-3 sm:grid-cols-2" noValidate>
        <input type="hidden" name="date" value={date} />
        {isToday && (
          <label className="flex min-h-11 items-center gap-2.5 sm:col-span-2">
            <input type="checkbox" name="walk_in" checked={walkIn} onChange={(x) => setWalkIn(x.target.checked)} className="h-5 w-5 accent-[#E8B07A]" />
            Walk-in: sätt till bords nu
          </label>
        )}
        {!walkIn && (
          <Field label="Tid" htmlFor="nb-time" error={e.time}><Input id="nb-time" name="time" defaultValue={v.time} type="time" step={900} required /></Field>
        )}
        <Field label="Antal" htmlFor="nb-party" error={e.party}><Input id="nb-party" name="party" inputMode="numeric" defaultValue={v.party ?? "2"} required /></Field>
        <Field label={walkIn ? "Namn (valfritt)" : "Namn"} htmlFor="nb-name" error={e.name}><Input id="nb-name" name="name" defaultValue={v.name} /></Field>
        <Field label="Telefon (valfritt)" htmlFor="nb-phone" error={e.phone}><Input id="nb-phone" name="phone" defaultValue={v.phone} type="tel" /></Field>
        {!walkIn && (
          <Field label="E-post (valfritt)" htmlFor="nb-email" error={e.email} hint="Inget mejl skickas automatiskt"><Input id="nb-email" name="email" defaultValue={v.email} type="email" /></Field>
        )}
        <Field label="Bord" htmlFor="nb-table" error={e.table_id} hint="Tomt = systemet väljer, även drop-in-bord">
          <Select id="nb-table" name="table_id" defaultValue={v.table_id ?? ""}>
            <option value="">Välj åt mig</option>
            {tables.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.capacity} pl)</option>)}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Anteckning" htmlFor="nb-notes" error={e.notes}><Textarea id="nb-notes" name="notes" defaultValue={v.notes} /></Field>
        </div>
        {state.message && <p className="text-sm text-danger sm:col-span-2" role="alert">{state.message}</p>}
        {state.ok && <p className={`text-sm sm:col-span-2 ${state.notice ? "text-accent" : "text-ok"}`} role="status">{state.notice ?? "Sparat."}</p>}
        <Button type="submit" disabled={pending} className="sm:col-span-2 sm:justify-self-start">{pending ? "Sparar…" : walkIn ? "Sätt till bords" : "Spara bokning"}</Button>
      </form>
  );
}
