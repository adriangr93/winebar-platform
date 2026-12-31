"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import { draftKey, draftRowToCount, formatChangeCl, FRACTIONS, type CountDraft, type CountDraftRow, type CountRow } from "@/lib/inventory";
import { submitCount, type CountResult } from "../actions";

type Wine = { id: string; name: string; meta: string; style: string; bottleSizeCl: number };

const EMPTY: CountDraftRow = { bottles: "", fraction: null, cl: "" };

function loadDraft(date: string): CountDraft {
  try {
    return JSON.parse(localStorage.getItem(draftKey(date)) ?? "{}") as CountDraft;
  } catch {
    return {};
  }
}

const noop = () => () => {};

export function CountForm({ wines, defaultDate }: { wines: Wine[]; defaultDate: string }) {
  const [date, setDate] = useState(defaultDate);
  // Utkastet finns bara i webbläsaren, så listan visas först när sidan körs där.
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-48 flex-col gap-1.5">
        <label htmlFor="count-date" className="text-sm font-medium text-muted">Datum</label>
        <Input id="count-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      {inBrowser ? <CountList key={date} wines={wines} date={date} /> : <p className="text-muted">Laddar…</p>}
    </div>
  );
}

function CountList({ wines, date }: { wines: Wine[]; date: string }) {
  const [draft, setDraft] = useState<CountDraft>(() => loadDraft(date));
  const [q, setQ] = useState("");
  const [result, setResult] = useState<CountResult | null>(null);
  const [pending, start] = useTransition();

  // Spara utkastet i webbläsaren, per datum.
  useEffect(() => {
    if (Object.keys(draft).length === 0) localStorage.removeItem(draftKey(date));
    else localStorage.setItem(draftKey(date), JSON.stringify(draft));
  }, [draft, date]);

  const update = (id: string, patch: Partial<CountDraftRow>) => {
    setResult(null);
    setDraft((d) => ({ ...d, [id]: { ...EMPTY, ...d[id], ...patch } }));
  };

  const status = useMemo(() => {
    const rows: CountRow[] = [];
    const invalid: string[] = [];
    for (const w of wines) {
      const r = draftRowToCount(w.id, draft[w.id], w.bottleSizeCl);
      if (r === "invalid") invalid.push(w.name);
      else if (r !== "empty") rows.push(r);
    }
    return { rows, invalid };
  }, [draft, wines]);

  const needle = q.trim().toLowerCase();
  const shown = wines.filter((w) => !needle || [w.name, w.meta].some((s) => s.toLowerCase().includes(needle)));
  const notFilled = (w: Wine) => !draft[w.id] || draft[w.id].bottles.trim() === "";

  const submit = () => start(async () => {
    const r = await submitCount(date, status.rows);
    setResult(r);
    if (r.ok) {
      localStorage.removeItem(draftKey(date));
      setDraft({});
    }
  });

  return (
    <div className="flex flex-col gap-4">
      <Input type="search" aria-label="Filtrera viner" placeholder="Filtrera på namn eller artikelnummer" value={q} onChange={(e) => setQ(e.target.value)} />

      <ul aria-label="Viner att räkna" className="flex flex-col divide-y divide-line rounded-2xl border border-line">
        {shown.map((w) => {
          const row = draft[w.id] ?? EMPTY;
          const bad = draftRowToCount(w.id, row, w.bottleSizeCl) === "invalid";
          return (
            <li key={w.id} className={cn("flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between", !notFilled(w) && "bg-card")}>
              <div className="flex min-w-0 flex-col">
                <span className="font-medium">{w.name}</span>
                <span className="text-xs text-faint">{[w.style, w.meta].filter(Boolean).join(" · ")}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Räkna ${w.name}`}>
                <div className="w-24"><Input aria-label={`Förseglade flaskor ${w.name}`} inputMode="numeric" placeholder="Flaskor" className={cn("text-right", bad && "border-danger")}
                  value={row.bottles} onChange={(e) => update(w.id, { bottles: e.target.value })} /></div>
                <span className="text-sm text-faint">Öppnad:</span>
                {FRACTIONS.map((f) => (
                  <button key={f.label} type="button" aria-pressed={row.fraction === f.value}
                    aria-label={`${f.label === "0" ? "Ingen öppnad" : `${f.label} flaska`} ${w.name}`}
                    onClick={() => update(w.id, { fraction: row.fraction === f.value ? null : f.value })}
                    className={cn("min-h-11 min-w-11 cursor-pointer rounded-full border text-base", row.fraction === f.value ? "border-accent bg-accent text-bg" : "border-line")}>
                    {f.label}
                  </button>
                ))}
                <div className="w-20"><Input aria-label={`Extra cl ${w.name}`} inputMode="decimal" placeholder="+ cl" className={cn("text-right", bad && "border-danger")}
                  value={row.cl} onChange={(e) => update(w.id, { cl: e.target.value })} /></div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-line bg-bg py-3">
        <p className="text-sm text-muted" role="status">
          {status.rows.length} av {wines.length} viner ifyllda
          {status.rows.length > 0 && status.rows.length < wines.length && " · de övriga lämnas orörda"}
        </p>
        {status.invalid.length > 0 && <p className="text-sm text-danger" role="alert">Rätta: {status.invalid.join(", ")} (hela flaskor, cl ≥ 0)</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={submit} disabled={pending || status.rows.length === 0 || status.invalid.length > 0}>
            {pending ? "Skickar…" : `Skicka inventering (${status.rows.length})`}
          </Button>
          {Object.keys(draft).length > 0 && !pending && (
            <Button variant="ghost" onClick={() => { if (window.confirm("Rensa allt du fyllt i för det här datumet?")) setDraft({}); }}>Rensa utkast</Button>
          )}
        </div>
        {result && !result.ok && <p className="text-sm text-danger" role="alert">{result.message}</p>}
      </div>

      {result?.ok && (
        <section aria-label="Resultat" className="flex flex-col gap-2 rounded-2xl border border-ok bg-card p-4">
          <p className="font-medium text-ok">Inventeringen är sparad: {result.count} viner. Saldot är uppdaterat.</p>
          {result.rows.filter((r) => r.varianceCl !== 0).length === 0 ? (
            <p className="text-sm text-muted">Inga avvikelser.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {result.rows.filter((r) => r.varianceCl !== 0).map((r) => (
                <li key={r.wineId} className="flex justify-between gap-3">
                  <span>{r.name}</span>
                  <span className={cn("tabular-nums", r.varianceCl < 0 ? "text-danger" : "text-ok")}>{formatChangeCl(r.varianceCl, r.bottleSizeCl)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
