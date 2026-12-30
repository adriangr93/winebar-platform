import { describe, expect, it } from "vitest";
import { filterWines, groupByStyle, pickGuide, type MenuWine } from "./menu";

function wine(p: Partial<MenuWine> & { name: string }): MenuWine {
  return {
    id: p.name, producer: null, vintage: null, country: null, region: null, grapes: [], style: "red",
    tastingNotes: null, glassPrice: 120, bottlePrice: 500, isByTheGlass: true, isSoldOut: false,
    body: 3, sweetness: 1, acidity: 3, ...p,
  };
}

describe("groupByStyle", () => {
  it("grupperar i fast ordning, glas först och sedan namn, och hoppar över tomma grupper", () => {
    const groups = groupByStyle([
      wine({ name: "Ö", style: "red" }),
      wine({ name: "B", style: "red", isByTheGlass: false }),
      wine({ name: "A", style: "red", isByTheGlass: false }),
      wine({ name: "C", style: "sparkling" }),
    ]);
    expect(groups.map((g) => g.title)).toEqual(["Bubbel", "Rött"]);
    expect(groups[1].wines.map((w) => w.name)).toEqual(["Ö", "A", "B"]);
  });
});

describe("filterWines", () => {
  const ws = [wine({ name: "a", style: "red" }), wine({ name: "b", style: "white", isByTheGlass: false })];
  it("filtrerar på stil och glas", () => {
    expect(filterWines(ws, { style: "white", glassOnly: false }).map((w) => w.name)).toEqual(["b"]);
    expect(filterWines(ws, { style: "all", glassOnly: true }).map((w) => w.name)).toEqual(["a"]);
  });
});

describe("pickGuide", () => {
  const ws = [
    wine({ name: "Lätt rött", style: "red", body: 2, sweetness: 1 }),
    wine({ name: "Fylligt rött", style: "red", body: 4, sweetness: 1 }),
    wine({ name: "Slut", style: "red", body: 2, sweetness: 1, isSoldOut: true }),
    wine({ name: "Flaska", style: "red", body: 2, sweetness: 1, isByTheGlass: false }),
    wine({ name: "Utan profil", style: "red", body: null, sweetness: null }),
    wine({ name: "Rosé", style: "rose", body: 2, sweetness: 1 }),
    wine({ name: "Orange", style: "orange", body: 3, sweetness: 1 }),
    wine({ name: "Cava", style: "sparkling", body: 2, sweetness: 1 }),
    wine({ name: "Alkfri", style: "non_alcoholic", body: 1, sweetness: 2 }),
  ];

  it("väljer bara på glas, ej slutsålda och med smakprofil, sorterat efter avstånd", () => {
    const r = pickGuide(ws, { choice: "red", body: 2, sweet: 1 });
    expect(r.wines[0].name).toBe("Lätt rött");
    expect(r.wines[1].name).toBe("Fylligt rött");
    expect(r.wines.map((w) => w.name)).not.toContain("Slut");
    expect(r.wines.map((w) => w.name)).not.toContain("Flaska");
    expect(r.wines.map((w) => w.name)).not.toContain("Utan profil");
    expect(r.wines).toHaveLength(3); // påfyllt från andra stilar
    expect(r.askStaff).toBe(false);
  });

  it("räknar rosé och orange till vitt", () => {
    const names = pickGuide(ws, { choice: "white", body: 2, sweet: 1 }).wines.map((w) => w.name);
    expect(names.slice(0, 2)).toEqual(["Rosé", "Orange"]);
  });

  it("utesluter alkoholfritt från Överraska mig och från påfyllning", () => {
    const r = pickGuide(ws, { choice: "any", body: 2, sweet: 3 });
    expect(r.wines.map((w) => w.name)).not.toContain("Alkfri");
    const red = pickGuide(ws, { choice: "red", body: 2, sweet: 3 });
    expect(red.wines.map((w) => w.name)).not.toContain("Alkfri");
  });

  it("visar bara alkoholfritt för Alkoholfritt och ber om personalen när det är för få", () => {
    const r = pickGuide(ws, { choice: "non_alcoholic", body: 2, sweet: 1 });
    expect(r.wines.map((w) => w.name)).toEqual(["Alkfri"]);
    expect(r.askStaff).toBe(true);
    const none = pickGuide(ws.filter((w) => w.style !== "non_alcoholic"), { choice: "non_alcoholic", body: 2, sweet: 1 });
    expect(none.wines).toEqual([]);
    expect(none.askStaff).toBe(true);
  });
});
