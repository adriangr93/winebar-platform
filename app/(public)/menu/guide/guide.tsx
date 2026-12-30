"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice, pickGuide, type GuideAnswers, type GuideChoice, type MenuWine } from "@/lib/menu";

type Q = { q: string; key: keyof GuideAnswers; a: { label: string; hint: string; v: GuideAnswers[keyof GuideAnswers] }[] };

const QUESTIONS: Q[] = [
  { q: "Vad är du sugen på?", key: "choice", a: [
    { label: "Något bubbligt", hint: "Cava, pét-nat, champagne", v: "sparkling" },
    { label: "Vitt eller orange", hint: "Friskt eller lite mer textur", v: "white" },
    { label: "Rött", hint: "Från lätt och kylt till stramt", v: "red" },
    { label: "Alkoholfritt", hint: "Lika gott, utan alkohol", v: "non_alcoholic" },
    { label: "Överraska mig", hint: "Vi väljer bland allt på glas", v: "any" as GuideChoice },
  ] },
  { q: "Lätt eller fylligt?", key: "body", a: [
    { label: "Lätt och friskt", hint: "Lättdrucket, bra till början av kvällen", v: 2 },
    { label: "Mittemellan", hint: "Lite mer kropp", v: 3 },
    { label: "Fylligt", hint: "Mycket smak och struktur", v: 4 },
  ] },
  { q: "Torrt eller med lite sötma?", key: "sweet", a: [
    { label: "Torrt", hint: "Ingen märkbar sötma", v: 1 },
    { label: "Lite sötma går bra", hint: "Fruktigt och runt", v: 3 },
  ] },
];

export function Guide({ wines }: { wines: MenuWine[] }) {
  const [answers, setAnswers] = useState<Partial<GuideAnswers>>({});
  const step = Object.keys(answers).length;
  const done = step >= QUESTIONS.length;
  const result = done ? pickGuide(wines, answers as GuideAnswers) : null;

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Link href="/menu" className="flex min-h-11 items-center gap-1.5 text-[15px] no-underline">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
          Till vinlistan
        </Link>
        <span className="text-[13px] text-faint">{done ? "Klart" : `Fråga ${step + 1} av ${QUESTIONS.length}`}</span>
      </div>
      <div className="flex gap-1.5" aria-hidden="true">
        {QUESTIONS.map((_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < step ? "bg-accent" : i === step ? "bg-[#8C6E5A]" : "bg-track"}`} />
        ))}
      </div>

      {!done && (
        <div className="flex flex-col gap-5">
          <h1 className="font-display text-[34px] font-semibold leading-tight">{QUESTIONS[step].q}</h1>
          <div className="flex flex-col gap-2.5">
            {QUESTIONS[step].a.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => setAnswers({ ...answers, [QUESTIONS[step].key]: a.v })}
                className="flex min-h-16 cursor-pointer flex-col items-start gap-0.5 rounded-2xl border border-line bg-card px-4 py-3.5 text-left"
              >
                <span className="text-[17px] font-semibold">{a.label}</span>
                <span className="text-[13px] text-muted">{a.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {result && (
        <div className="flex flex-col gap-4">
          <h1 className="font-display text-[34px] font-semibold leading-tight">
            {result.wines.length ? "Prova något av de här" : "Fråga personalen"}
          </h1>
          {result.wines.length > 0 && (
            <p className="text-[15px] leading-relaxed text-muted">Utifrån dina svar, bland det vi serverar på glas i kväll. Fråga gärna personalen om en smakskvätt.</p>
          )}
          {result.wines.map((w) => (
            <article key={w.id} className="flex flex-col gap-1.5 rounded-2xl bg-card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-semibold">{w.name}</h2>
                {w.glassPrice != null && <span className="shrink-0 text-sm font-semibold">{formatPrice(w.glassPrice)} / glas</span>}
              </div>
              {w.tastingNotes && <p className="text-sm leading-relaxed text-soft">{w.tastingNotes}</p>}
              <p className="text-xs text-faint">Fyllighet {w.body} av 5 · sötma {w.sweetness} av 5</p>
            </article>
          ))}
          {result.askStaff && <p className="text-[15px] text-muted">Fråga personalen, vi har fler alkoholfria alternativ.</p>}
          <button
            type="button"
            onClick={() => setAnswers({})}
            className="min-h-11 cursor-pointer self-start rounded-full border border-accent px-4 text-[15px] font-medium text-accent"
          >
            Börja om
          </button>
        </div>
      )}
    </>
  );
}
