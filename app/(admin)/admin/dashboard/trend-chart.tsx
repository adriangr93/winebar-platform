import { formatPercent, type WeekRow } from "@/lib/margins";

// Faktisk och teoretisk TG per vecka med målet som streckad linje. Ren SVG.
// Veckor utan försäljning får ingen punkt (linjen bryts), i stället för 0 %.
export function TrendChart({ weeks, target }: { weeks: WeekRow[]; target: number }) {
  const W = 720, H = 220, L = 44, R = 12, T = 12, B = 28;
  const values = weeks.flatMap((w) => [w.actual_margin, w.theoretical_margin]).filter((v): v is number => v != null);
  const lo = Math.max(0, Math.floor((Math.min(target, ...values) - 0.05) * 10) / 10);
  const hi = Math.min(1, Math.ceil((Math.max(target, ...values) + 0.02) * 10) / 10);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(weeks.length - 1, 1);
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo || 1);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += 0.1) ticks.push(Math.round(v * 10) / 10);

  const path = (key: "actual_margin" | "theoretical_margin") => {
    let d = "";
    let pen = false;
    weeks.forEach((w, i) => {
      const v = w[key];
      if (v == null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const weekNo = (iso: string) => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
    const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((d.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  };

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Bruttomarginal per vecka, de senaste 12 veckorna" className="w-full">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-track)" strokeWidth="1" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-faint)">{Math.round(v * 100)} %</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="var(--color-accent)" strokeDasharray="6 4" strokeWidth="1.5" />
        <path d={path("theoretical_margin")} fill="none" stroke="var(--color-faint)" strokeWidth="2" strokeDasharray="2 3" />
        <path d={path("actual_margin")} fill="none" stroke="var(--color-fg)" strokeWidth="2.5" />
        {weeks.map((w, i) => (
          <g key={w.week_start}>
            {w.actual_margin != null && (
              <circle cx={x(i)} cy={y(w.actual_margin)} r="4" fill={w.actual_margin >= target ? "var(--color-ok)" : "var(--color-danger)"}>
                <title>{`v. ${weekNo(w.week_start)}: faktisk ${formatPercent(w.actual_margin)}, teoretisk ${formatPercent(w.theoretical_margin)}`}</title>
              </circle>
            )}
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-faint)">v. {weekNo(w.week_start)}</text>
          </g>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-faint">
        <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-fg align-middle" />Faktisk TG</span>
        <span><span aria-hidden className="mr-1 inline-block w-4 border-t-2 border-dotted border-faint align-middle" />Teoretisk TG</span>
        <span><span aria-hidden className="mr-1 inline-block w-4 border-t-2 border-dashed border-accent align-middle" />Mål {formatPercent(target)}</span>
        <span>Inventeringsavvikelser räknas på inventeringsdagen, så en vecka med inventering kan se sämre ut.</span>
      </figcaption>
    </figure>
  );
}
