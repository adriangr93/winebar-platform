"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import { ACTION_TITLES, formatCl, MANUAL_TYPES, SPOILAGE_REASONS, type ManualType } from "@/lib/inventory";
import { recordMovement, type MovementState } from "./actions";

export type PanelWine = { id: string; name: string; bottleSizeCl: number; openCl: number };

const chip = "min-h-11 cursor-pointer rounded-full border px-3.5 text-sm font-medium";

// Snabbåtgärder per vin. Formuläret öppnas under raden.
export function StockActions({ wine }: { wine: PanelWine }) {
  const [open, setOpen] = useState<ManualType | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label={`Åtgärder för ${wine.name}`}>
        {MANUAL_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            aria-expanded={open === t}
            onClick={() => setOpen(open === t ? null : t)}
            className={cn(chip, open === t ? "border-accent bg-accent text-bg" : "border-line text-fg hover:bg-raised")}
          >
            {ACTION_TITLES[t]}
          </button>
        ))}
      </div>
      {open && <MovementForm key={open} wine={wine} type={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function MovementForm({ wine, type, onClose }: { wine: PanelWine; type: ManualType; onClose: () => void }) {
  const [state, action, pending] = useActionState<MovementState, FormData>(recordMovement, {});
  return (
    <form
      // onSubmit i stället för action={…}: React tömmer annars formuläret även när sparningen misslyckas.
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}
      className="flex flex-col gap-3 rounded-xl border border-line bg-bg p-3"
    >
      <input type="hidden" name="wine_id" value={wine.id} />
      <input type="hidden" name="type" value={type} />
      {/* Ny nyckel efter lyckad sparning tömmer fälten, så att samma rörelse inte skickas två gånger av misstag. */}
      <Fields key={state.stamp ?? 0} wine={wine} type={type} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Sparar…" : `Spara ${ACTION_TITLES[type].toLowerCase()}`}</Button>
        <Button variant="ghost" onClick={onClose}>Stäng</Button>
        {state.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}
        {state.ok && !state.error && <p className="text-sm text-ok" role="status">{state.ok}</p>}
      </div>
    </form>
  );
}

function Fields({ wine, type }: { wine: PanelWine; type: ManualType }) {
  const [bottles, setBottles] = useState("");
  const [cl, setCl] = useState("");
  const [reason, setReason] = useState("");
  const [direction, setDirection] = useState<"plus" | "minus">("minus");

  const ids = { b: `b-${wine.id}-${type}`, c: `c-${wine.id}-${type}`, n: `n-${wine.id}-${type}` };
  const quick = (b: string, c: string) => { setBottles(b); setCl(c); };
  const openCl = Math.max(0, wine.openCl);

  return (
    <>
      {type === "manual_adjustment" && (
        <div className="flex gap-2" role="radiogroup" aria-label="Riktning">
          {(["plus", "minus"] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={direction === d} onClick={() => setDirection(d)}
              className={cn(chip, direction === d ? "border-accent bg-accent text-bg" : "border-line text-fg")}>
              {d === "plus" ? "Lägg till" : "Dra av"}
            </button>
          ))}
          <input type="hidden" name="direction" value={direction} />
        </div>
      )}

      {type === "staff_tasting" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={cn(chip, "border-line")} onClick={() => quick("", "7.5")}>Provglas 7,5 cl</button>
          <button type="button" className={cn(chip, "border-line")} onClick={() => quick("", "15")}>Glas 15 cl</button>
          <button type="button" className={cn(chip, "border-line")} onClick={() => quick("1", "")}>Hel flaska</button>
        </div>
      )}

      {type === "spoilage" && (
        <>
          <div className="flex flex-wrap gap-2">
            {openCl > 0 && <button type="button" className={cn(chip, "border-line")} onClick={() => quick("", String(openCl))}>Resten av öppnad ({formatCl(openCl)})</button>}
            <button type="button" className={cn(chip, "border-line")} onClick={() => quick("1", "")}>En förseglad flaska</button>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Orsak">
            {SPOILAGE_REASONS.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)}
                className={cn(chip, reason === r ? "border-accent bg-accent text-bg" : "border-line text-muted")}>
                {r}
              </button>
            ))}
            <input type="hidden" name="reason" value={reason} />
          </div>
        </>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-28 flex-col gap-1.5">
          <label htmlFor={ids.b} className="text-sm font-medium text-muted">{type === "spoilage" || type === "staff_tasting" ? "Förseglade flaskor" : "Flaskor"}</label>
          <Input id={ids.b} name="bottles" inputMode="numeric" value={bottles} onChange={(e) => setBottles(e.target.value)} placeholder="0" />
        </div>
        {type !== "restock" && (
          <div className="flex w-28 flex-col gap-1.5">
            <label htmlFor={ids.c} className="text-sm font-medium text-muted">Cl ur öppnad flaska</label>
            <Input id={ids.c} name="cl" inputMode="decimal" value={cl} onChange={(e) => setCl(e.target.value)} placeholder="0" />
          </div>
        )}
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <label htmlFor={ids.n} className="text-sm font-medium text-muted">
            {type === "manual_adjustment" ? "Orsak (krävs)" : type === "restock" ? "Notering (t.ex. leverantör)" : "Notering"}
          </label>
          <Input id={ids.n} name="note" maxLength={500} />
        </div>
      </div>

    </>
  );
}
