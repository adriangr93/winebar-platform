"use client";

import { useState } from "react";
import { filterWines, groupByStyle, STYLE_ORDER, STYLE_TITLES, type MenuWine, type WineStyle } from "@/lib/menu";
import { WineCard } from "@/components/menu/wine-card";

export function MenuList({ wines }: { wines: MenuWine[] }) {
  const [style, setStyle] = useState<WineStyle | "all">("all");
  const [glassOnly, setGlassOnly] = useState(false);
  const available = STYLE_ORDER.filter((s) => wines.some((w) => w.style === s));
  const shown = filterWines(wines, { style, glassOnly });
  const chips: Array<{ key: WineStyle | "all"; label: string }> = [
    { key: "all", label: "Alla" },
    ...available.map((s) => ({ key: s, label: STYLE_TITLES[s] })),
  ];

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrera på stil">
          {chips.map((c) => {
            const on = style === c.key;
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={on}
                onClick={() => setStyle(c.key)}
                className={`min-h-11 cursor-pointer rounded-full border px-3.5 text-sm font-medium ${on ? "border-accent bg-accent text-bg" : "border-line text-fg"}`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={glassOnly}
          onClick={() => setGlassOnly(!glassOnly)}
          className="flex min-h-11 cursor-pointer items-center gap-2.5 self-start rounded-full border border-line pl-2.5 pr-3.5 text-sm"
        >
          <span className={`flex h-5 w-[34px] items-center rounded-full p-0.5 ${glassOnly ? "justify-end bg-accent" : "justify-start bg-line"}`}>
            <span className="h-4 w-4 rounded-full bg-fg" />
          </span>
          Bara viner på glas
        </button>
        <p className="text-[13px] text-faint" aria-live="polite">{shown.length} {shown.length === 1 ? "vin visas" : "viner visas"}</p>
      </div>

      {groupByStyle(shown).map((g) => (
        <section key={g.style} className="flex flex-col gap-3">
          <h2 className="mt-2 font-display text-2xl font-medium text-accent-strong">{g.title}</h2>
          {g.wines.map((w) => <WineCard key={w.id} wine={w} />)}
        </section>
      ))}
      {shown.length === 0 && <p className="text-muted">Inga viner matchar filtret.</p>}
    </>
  );
}
