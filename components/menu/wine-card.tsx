import { formatPrice, wineMeta, type MenuWine } from "@/lib/menu";
import { TasteBars } from "./taste-bars";

export function WineCard({ wine }: { wine: MenuWine }) {
  return (
    <article className={`flex flex-col gap-2.5 rounded-2xl bg-card p-4 ${wine.isSoldOut ? "opacity-55" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-[17px] font-semibold leading-snug">{wine.name}</h3>
          <p className="text-[13px] leading-snug text-muted">{wineMeta(wine)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5 text-sm">
          <span className="font-semibold">
            {wine.isByTheGlass && wine.glassPrice != null ? `${formatPrice(wine.glassPrice)} / glas` : "Bara flaska"}
          </span>
          <span className="text-muted">{formatPrice(wine.bottlePrice)} / flaska</span>
        </div>
      </div>
      {wine.isSoldOut && (
        <span className="self-start rounded-md bg-track px-2 py-1 text-xs font-semibold uppercase tracking-wider">Slut för i kväll</span>
      )}
      {wine.tastingNotes && <p className="text-sm leading-relaxed text-soft">{wine.tastingNotes}</p>}
      <TasteBars body={wine.body} sweetness={wine.sweetness} acidity={wine.acidity} />
    </article>
  );
}
