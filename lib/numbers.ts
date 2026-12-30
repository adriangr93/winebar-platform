// Tolkar tal som de skrivs i svenska kalkylark och formulär: "125,50 kr", "1 250", "125.5".
export function parseNumber(input: unknown): number | null {
  if (input == null) return null;
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  const s = String(input).replace(/kr|sek|:-/gi, "").replace(/[\s\u00a0]/g, "").replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
