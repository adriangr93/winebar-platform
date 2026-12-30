import type { Database } from "@/lib/types/database";

export type WineStyle = Database["public"]["Enums"]["wine_style"];

export type MenuWine = {
  id: string;
  name: string;
  producer: string | null;
  vintage: number | null;
  country: string | null;
  region: string | null;
  grapes: string[];
  style: WineStyle;
  tastingNotes: string | null;
  glassPrice: number | null;
  bottlePrice: number;
  isByTheGlass: boolean;
  isSoldOut: boolean;
  body: number | null;
  sweetness: number | null;
  acidity: number | null;
};

export const STYLE_ORDER: WineStyle[] = ["sparkling", "white", "orange", "rose", "red", "sweet", "non_alcoholic"];

export const STYLE_TITLES: Record<WineStyle, string> = {
  sparkling: "Bubbel",
  white: "Vitt",
  orange: "Orange",
  rose: "Rosé",
  red: "Rött",
  sweet: "Sött",
  non_alcoholic: "Alkoholfritt",
};

const byName = (a: MenuWine, b: MenuWine) => a.name.localeCompare(b.name, "sv");

export function groupByStyle(wines: MenuWine[]): { style: WineStyle; title: string; wines: MenuWine[] }[] {
  return STYLE_ORDER.map((style) => ({
    style,
    title: STYLE_TITLES[style],
    wines: wines
      .filter((w) => w.style === style)
      .sort((a, b) => Number(b.isByTheGlass) - Number(a.isByTheGlass) || byName(a, b)),
  })).filter((g) => g.wines.length > 0);
}

export function filterWines(wines: MenuWine[], f: { style: WineStyle | "all"; glassOnly: boolean }): MenuWine[] {
  return wines.filter((w) => (f.style === "all" || w.style === f.style) && (!f.glassOnly || w.isByTheGlass));
}

export type GuideChoice = "sparkling" | "white" | "red" | "non_alcoholic" | "any";
export type GuideAnswers = { choice: GuideChoice; body: 2 | 3 | 4; sweet: 1 | 3 };

const CHOICE_STYLES: Record<Exclude<GuideChoice, "any">, WineStyle[]> = {
  sparkling: ["sparkling"],
  white: ["white", "orange", "rose"],
  red: ["red"],
  non_alcoholic: ["non_alcoholic"],
};

// Guidens förslag: högst tre viner på glas i kväll, närmast svaren i fyllighet och sötma.
// Alkoholfritt blandas aldrig med alkoholhaltigt, åt något håll.
export function pickGuide(wines: MenuWine[], a: GuideAnswers): { wines: MenuWine[]; askStaff: boolean } {
  const eligible = wines.filter((w) => w.isByTheGlass && !w.isSoldOut && w.body != null && w.sweetness != null);
  const distance = (w: MenuWine) => Math.abs((w.body ?? 0) - a.body) + Math.abs((w.sweetness ?? 0) - a.sweet);
  const rank = (ws: MenuWine[]) => [...ws].sort((x, y) => distance(x) - distance(y) || byName(x, y));

  if (a.choice === "non_alcoholic") {
    const picked = rank(eligible.filter((w) => w.style === "non_alcoholic")).slice(0, 3);
    return { wines: picked, askStaff: picked.length < 3 };
  }

  const alcoholic = eligible.filter((w) => w.style !== "non_alcoholic");
  const primary = a.choice === "any" ? alcoholic : alcoholic.filter((w) => CHOICE_STYLES[a.choice as Exclude<GuideChoice, "any">].includes(w.style));
  const picked = rank(primary).slice(0, 3);
  if (picked.length < 3) {
    const rest = rank(alcoholic.filter((w) => !picked.includes(w)));
    picked.push(...rest.slice(0, 3 - picked.length));
  }
  return { wines: picked, askStaff: false };
}

export function formatPrice(kr: number): string {
  return `${new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 2 }).format(kr)} kr`;
}

export function wineMeta(w: Pick<MenuWine, "producer" | "region" | "country" | "vintage" | "grapes">): string {
  const place = [w.region, w.country].filter(Boolean).join(", ");
  return [w.producer, place, w.vintage ? String(w.vintage) : "NV", w.grapes.join(", ")].filter(Boolean).join(" · ");
}
