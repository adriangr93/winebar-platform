"use client";

import Link from "next/link";
import Papa from "papaparse";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { autoMapping, decodeText, diffRows, IMPORT_FIELDS, parseRows, splitHeader, type ExistingWine, type ImportField } from "@/lib/import";
import { importWines, type ImportResult } from "./actions";

type Table = unknown[][];

const STATUS = { new: "Ny", update: "Uppdateras", error: "Fel" } as const;

export function Importer({ existing }: { existing: Record<string, ExistingWine> }) {
  const [table, setTable] = useState<Table | null>(null);
  const [mapping, setMapping] = useState<(ImportField | null)[]>([]);
  const [readError, setReadError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function load(t: Table) {
    const { header } = splitHeader(t);
    if (header.length === 0) { setReadError("Filen verkar vara tom."); return; }
    setReadError(null);
    setResult(null);
    setTable(t);
    setMapping(autoMapping(header));
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import("read-excel-file/browser");
        load((await readSheet(file)) as Table);
      } else {
        const text = decodeText(await file.arrayBuffer());
        load(Papa.parse<string[]>(text, { skipEmptyLines: false }).data);
      }
    } catch {
      setReadError("Kunde inte läsa filen. Spara den som .xlsx eller .csv och försök igen.");
    }
  }

  const split = useMemo(() => (table ? splitHeader(table) : null), [table]);
  const preview = useMemo(() => {
    if (!split) return [];
    return diffRows(parseRows(split.body, mapping), new Map(Object.entries(existing)));
  }, [split, mapping, existing]);

  const valid = preview.filter((p) => p.status !== "error");
  const counts = { new: preview.filter((p) => p.status === "new").length, update: preview.filter((p) => p.status === "update").length, error: preview.filter((p) => p.status === "error").length };
  const hasSku = mapping.includes("pos_sku");

  function save() {
    start(async () => {
      const res = await importWines(valid.map((p) => p.data), valid.map((p) => p.row));
      setResult(res);
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-4 rounded-2xl bg-card p-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="file" className="text-sm font-medium text-muted">Välj fil (.xlsx eller .csv)</label>
          <input id="file" type="file" accept=".xlsx,.csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} className="min-h-11 text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border file:border-line file:bg-transparent file:px-4 file:text-fg" />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="paste" className="text-sm font-medium text-muted">…eller klistra in från kalkylarket</label>
          <textarea id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} rows={3} placeholder="Markera rubriker och rader i Excel, kopiera och klistra in här" className="rounded-xl border border-line bg-bg p-3 text-sm" />
          <Button variant="outline" className="self-start" disabled={!paste.trim()} onClick={() => load(Papa.parse<string[]>(paste.replace(/^[\r\n]+|[\r\n]+$/g, "")).data)}>Läs in</Button>
        </div>
        {readError && <p className="text-sm text-danger sm:col-span-2" role="alert">{readError}</p>}
      </section>

      {split && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-medium">Kolumner</h2>
          <p className="text-sm text-muted">Rubrikerna lästes från rad {split.headerRow}. Kontrollera vilken kolumn som är vad. Kolumner som är satta till Ignorera läses inte in.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {split.header.map((h, i) => (
              <label key={i} className="flex flex-col gap-1 text-sm">
                <span className="text-faint">{h || `Kolumn ${i + 1}`}</span>
                <select
                  value={mapping[i] ?? ""}
                  onChange={(e) => setMapping(mapping.map((m, j) => (j === i ? ((e.target.value || null) as ImportField | null) : m)))}
                  className="min-h-11 rounded-xl border border-line bg-card px-3"
                >
                  <option value="">Ignorera</option>
                  {(Object.keys(IMPORT_FIELDS) as ImportField[]).map((f) => <option key={f} value={f}>{IMPORT_FIELDS[f]}</option>)}
                </select>
              </label>
            ))}
          </div>
          {!hasSku && <p className="text-sm text-danger" role="alert">Välj vilken kolumn som är Artikelnummer.</p>}
        </section>
      )}

      {split && hasSku && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-medium">Förhandsvisning</h2>
          <p className="text-sm text-muted">
            {counts.new} nya · {counts.update} uppdateras · {counts.error} med fel (sparas inte). Tomma celler ändrar ingenting, och viner som saknas i filen lämnas orörda.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-card text-faint">
                <tr><th className="p-3 font-medium">Rad</th><th className="p-3 font-medium">Status</th><th className="p-3 font-medium">Artikelnr</th><th className="p-3 font-medium">Namn</th><th className="p-3 font-medium">Detaljer</th></tr>
              </thead>
              <tbody>
                {preview.map((p) => (
                  <tr key={p.row} className="border-t border-line align-top">
                    <td className="p-3 text-faint">{p.row}</td>
                    <td className={`p-3 font-medium ${p.status === "error" ? "text-danger" : p.status === "new" ? "text-ok" : "text-accent"}`}>{STATUS[p.status]}</td>
                    <td className="p-3">{p.data.pos_sku ?? "–"}</td>
                    <td className="p-3">{p.data.name ?? (p.data.pos_sku ? String(existing[p.data.pos_sku]?.name ?? "–") : "–")}</td>
                    <td className="p-3 text-muted">
                      {p.status === "error" ? p.errors.join(" · ") : [p.changes.length ? `Ändras: ${p.changes.join(", ")}` : p.status === "update" ? "Inga ändringar" : "", p.addBottles ? `+${p.addBottles} flaskor` : ""].filter(Boolean).join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result?.ok === false && <p className="text-sm text-danger" role="alert">Inget sparades: {result.error}</p>}
          {result?.ok ? (
            <p className="text-ok" role="status">
              Klart: {result.created} nya och {result.updated} uppdaterade viner. <Link href="/admin/wines">Till vinregistret</Link>
            </p>
          ) : (
            <Button className="self-start" disabled={pending || valid.length === 0 || valid.length > 500} onClick={save}>
              {pending ? "Sparar…" : `Spara ${valid.length} viner`}
            </Button>
          )}
          {valid.length > 500 && <p className="text-sm text-danger">Högst 500 viner per import. Dela upp filen.</p>}
        </section>
      )}
    </div>
  );
}
