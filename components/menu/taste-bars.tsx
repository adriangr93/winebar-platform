const LABELS = [
  ["Fyllighet", "body"],
  ["Sötma", "sweetness"],
  ["Syra", "acidity"],
] as const;

export function TasteBars({ body, sweetness, acidity }: { body: number | null; sweetness: number | null; acidity: number | null }) {
  const values = { body, sweetness, acidity };
  if (body == null && sweetness == null && acidity == null) return null;
  return (
    <dl className="grid grid-cols-[72px_1fr] items-center gap-x-2.5 gap-y-1.5 text-xs text-faint">
      {LABELS.map(([label, key]) => {
        const v = values[key];
        if (v == null) return null;
        return (
          <div key={key} className="contents">
            <dt>{label}</dt>
            <dd role="img" aria-label={`${label} ${v} av 5`} className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= v ? "bg-accent" : "bg-track"}`} />
              ))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
