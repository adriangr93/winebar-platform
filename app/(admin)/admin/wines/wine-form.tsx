"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { STYLE_ORDER, STYLE_TITLES } from "@/lib/menu";
import { parseNumber } from "@/lib/numbers";
import { grossMargin } from "@/lib/wines";
import { saveWine, type SaveState } from "./actions";

export type WineFormValues = {
  id?: string;
  pos_sku: string; name: string; producer: string; vintage: string; country: string; region: string;
  grapes: string; style: string; tasting_notes: string; food_pairings: string; bottle_size_cl: string;
  bottle_price_inc_vat: string; glass_price_inc_vat: string; purchase_price_ex_vat: string;
  is_by_the_glass: boolean; is_active: boolean; body: string; sweetness: string; acidity: string;
};

export const EMPTY_WINE: WineFormValues = {
  pos_sku: "", name: "", producer: "", vintage: "", country: "", region: "", grapes: "", style: "red",
  tasting_notes: "", food_pairings: "", bottle_size_cl: "75", bottle_price_inc_vat: "", glass_price_inc_vat: "",
  purchase_price_ex_vat: "", is_by_the_glass: false, is_active: true, body: "", sweetness: "", acidity: "",
};

function pct(m: number | null) {
  return m == null ? "–" : `${Math.round(m * 100)} %`;
}

function TastePicker({ name, label, value, onChange, error }: { name: string; label: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium text-muted">{label}</legend>
      <input type="hidden" name={name} value={value} />
      <div className="flex gap-1.5">
        {["1", "2", "3", "4", "5"].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${label} ${n} av 5`}
            onClick={() => onChange(value === n ? "" : n)}
            className={`h-11 w-11 cursor-pointer rounded-xl border text-sm font-semibold ${value !== "" && Number(n) <= Number(value) ? "border-accent bg-accent text-bg" : "border-line text-fg"}`}
          >
            {n}
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
    </fieldset>
  );
}

export function WineForm({ initial, vatRate, isNew }: { initial: WineFormValues; vatRate: number; isNew: boolean }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveWine, {});
  const [v, setV] = useState(initial);
  // Styrt fält: React nollställer okontrollerade fält efter varje formuläråtgärd.
  const [bottles, setBottles] = useState("");
  const set = (k: keyof WineFormValues) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const e = state.errors ?? {};
  const cost = parseNumber(v.purchase_price_ex_vat);
  const bottleCl = parseNumber(v.bottle_size_cl) || 75;
  const bottleTg = grossMargin(parseNumber(v.bottle_price_inc_vat) || null, Number.isNaN(cost) ? null : cost, vatRate);
  const glassTg = grossMargin(parseNumber(v.glass_price_inc_vat) || null, Number.isNaN(cost) ? null : cost, vatRate, 15, bottleCl);

  return (
    <form action={action} className="flex flex-col gap-6" noValidate>
      {v.id && <input type="hidden" name="id" value={v.id} />}
      {state.message && <p className="rounded-xl bg-card p-3 text-sm text-danger" role="alert">{state.message}</p>}

      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Namn" htmlFor="name" error={e.name}><Input id="name" name="name" value={v.name} onChange={set("name")} required /></Field>
        <Field label="Artikelnummer i kassan" htmlFor="pos_sku" error={e.pos_sku}><Input id="pos_sku" name="pos_sku" value={v.pos_sku} onChange={set("pos_sku")} required /></Field>
        <Field label="Producent" htmlFor="producer" error={e.producer}><Input id="producer" name="producer" value={v.producer} onChange={set("producer")} /></Field>
        <Field label="Stil" htmlFor="style" error={e.style}>
          <Select id="style" name="style" value={v.style} onChange={set("style")}>
            {STYLE_ORDER.map((s) => <option key={s} value={s}>{STYLE_TITLES[s]}</option>)}
          </Select>
        </Field>
        <Field label="Årgång" htmlFor="vintage" error={e.vintage} hint="Tomt för NV"><Input id="vintage" name="vintage" inputMode="numeric" value={v.vintage} onChange={set("vintage")} /></Field>
        <Field label="Druvor" htmlFor="grapes" error={e.grapes} hint="Kommaseparerade"><Input id="grapes" name="grapes" value={v.grapes} onChange={set("grapes")} /></Field>
        <Field label="Land" htmlFor="country" error={e.country}><Input id="country" name="country" value={v.country} onChange={set("country")} /></Field>
        <Field label="Region" htmlFor="region" error={e.region}><Input id="region" name="region" value={v.region} onChange={set("region")} /></Field>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Smaknotis" htmlFor="tasting_notes" error={e.tasting_notes}><Textarea id="tasting_notes" name="tasting_notes" value={v.tasting_notes} onChange={set("tasting_notes")} /></Field>
        <Field label="Passar till" htmlFor="food_pairings" error={e.food_pairings}><Textarea id="food_pairings" name="food_pairings" value={v.food_pairings} onChange={set("food_pairings")} /></Field>
      </section>

      <section className="flex flex-wrap gap-6">
        <TastePicker name="body" label="Fyllighet" value={v.body} onChange={(x) => setV({ ...v, body: x })} error={e.body} />
        <TastePicker name="sweetness" label="Sötma" value={v.sweetness} onChange={(x) => setV({ ...v, sweetness: x })} error={e.sweetness} />
        <TastePicker name="acidity" label="Syra" value={v.acidity} onChange={(x) => setV({ ...v, acidity: x })} error={e.acidity} />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Field label="Flaskpris inkl. moms" htmlFor="bottle_price_inc_vat" error={e.bottle_price_inc_vat} hint={`TG ${pct(bottleTg)}`}>
          <Input id="bottle_price_inc_vat" name="bottle_price_inc_vat" inputMode="decimal" value={v.bottle_price_inc_vat} onChange={set("bottle_price_inc_vat")} />
        </Field>
        <Field label="Glaspris inkl. moms (15 cl)" htmlFor="glass_price_inc_vat" error={e.glass_price_inc_vat} hint={`TG ${pct(glassTg)}`}>
          <Input id="glass_price_inc_vat" name="glass_price_inc_vat" inputMode="decimal" value={v.glass_price_inc_vat} onChange={set("glass_price_inc_vat")} />
        </Field>
        <Field label="Inköpspris exkl. moms" htmlFor="purchase_price_ex_vat" error={e.purchase_price_ex_vat} hint="Valfritt, syns bara för ägaren">
          <Input id="purchase_price_ex_vat" name="purchase_price_ex_vat" inputMode="decimal" value={v.purchase_price_ex_vat} onChange={set("purchase_price_ex_vat")} />
        </Field>
        <Field label="Flaskstorlek (cl)" htmlFor="bottle_size_cl" error={e.bottle_size_cl}>
          <Input id="bottle_size_cl" name="bottle_size_cl" inputMode="decimal" value={v.bottle_size_cl} onChange={set("bottle_size_cl")} />
        </Field>
        {isNew && (
          <Field label="Antal flaskor i lager" htmlFor="initial_bottles" error={e.initial_bottles}>
            <Input id="initial_bottles" name="initial_bottles" inputMode="numeric" value={bottles} onChange={(x) => setBottles(x.target.value)} />
          </Field>
        )}
      </section>

      <section className="flex flex-wrap gap-6">
        <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
          <input type="checkbox" name="is_by_the_glass" checked={v.is_by_the_glass} onChange={(x) => setV({ ...v, is_by_the_glass: x.target.checked })} className="h-5 w-5 accent-[#E8B07A]" />
          Säljs på glas
        </label>
        <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
          <input type="checkbox" name="is_active" checked={v.is_active} onChange={(x) => setV({ ...v, is_active: x.target.checked })} className="h-5 w-5 accent-[#E8B07A]" />
          Aktivt (syns i vinlistan)
        </label>
      </section>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Sparar…" : "Spara"}</Button>
        <Link href="/admin/wines" className="inline-flex min-h-11 items-center px-2">Avbryt</Link>
      </div>
    </form>
  );
}
