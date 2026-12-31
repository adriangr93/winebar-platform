"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { recordDelivery, type DeliveryState } from "../actions";

type Row = { id: string; name: string; meta: string; stock: string };

export function DeliveryForm({ wines }: { wines: Row[] }) {
  const [state, action, pending] = useActionState<DeliveryState, FormData>(recordDelivery, {});
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();

  return (
    // key = stamp tömmer formuläret efter en lyckad leverans.
    <form
      key={state.stamp ?? 0}
      // onSubmit i stället för action={…}: React tömmer annars formuläret även när sparningen misslyckas.
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}
      className="flex flex-col gap-4"
    >
      <Input type="search" aria-label="Filtrera viner" placeholder="Filtrera på namn eller artikelnummer" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul aria-label="Viner i leveransen" className="flex flex-col divide-y divide-line rounded-2xl border border-line">
        {wines.map((w) => {
          const hidden = needle && ![w.name, w.meta].some((s) => s.toLowerCase().includes(needle));
          return (
            // Dolda rader ligger kvar i formuläret så att redan ifyllda antal skickas med.
            <li key={w.id} hidden={!!hidden} className="flex items-center justify-between gap-3 px-4 py-2">
              <label htmlFor={`d-${w.id}`} className="flex min-w-0 flex-col">
                <span className="font-medium">{w.name}</span>
                <span className="text-xs text-faint">{w.meta} · i lager {w.stock}</span>
              </label>
              <div className="w-24 shrink-0"><Input id={`d-${w.id}`} name={`bottles_${w.id}`} inputMode="numeric" placeholder="0" className="text-right" aria-label={`Flaskor ${w.name}`} /></div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="delivery-note" className="text-sm font-medium text-muted">Notering (leverantör, följesedel)</label>
        <Input id="delivery-note" name="note" maxLength={500} />
      </div>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line bg-bg py-3">
        <Button type="submit" disabled={pending}>{pending ? "Sparar…" : "Spara leveransen"}</Button>
        {state.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}
        {state.ok && !state.error && <p className="text-sm text-ok" role="status">{state.ok}</p>}
      </div>
    </form>
  );
}
