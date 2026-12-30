import { describe, expect, it } from "vitest";
import { autoMapping, decodeText, diffRows, mapRpcError, matchHeader, parseBool, parsePrice, parseRows, parseStyle, splitHeader } from "./import";

describe("matchHeader", () => {
  it("känner igen svenska och engelska rubriker", () => {
    expect(matchHeader("Artikelnummer")).toBe("pos_sku");
    expect(matchHeader("SKU")).toBe("pos_sku");
    expect(matchHeader("art.nr")).toBe("pos_sku");
    expect(matchHeader("Pris flaska")).toBe("bottle_price_inc_vat");
    expect(matchHeader("Inköpspris")).toBe("purchase_price_ex_vat");
    expect(matchHeader("Antal flaskor")).toBe("add_bottles");
    expect(matchHeader("Okänd kolumn")).toBeNull();
  });
});

describe("tolkning av celler", () => {
  it("parsePrice klarar decimalkomma och kr", () => {
    expect(parsePrice("125,50 kr")).toBe(125.5);
    expect(parsePrice("1 250")).toBe(1250);
    expect(parsePrice("")).toBeNull();
    expect(Number.isNaN(parsePrice("gratis"))).toBe(true);
  });
  it("parseBool", () => {
    expect(parseBool("x")).toBe(true);
    expect(parseBool("Ja")).toBe(true);
    expect(parseBool("nej")).toBe(false);
    expect(parseBool("")).toBeNull();
    expect(parseBool("kanske")).toBe("invalid");
  });
  it("parseStyle", () => {
    expect(parseStyle("Rött")).toBe("red");
    expect(parseStyle("mousserande")).toBe("sparkling");
    expect(parseStyle("Rosé")).toBe("rose");
    expect(parseStyle("alkoholfritt")).toBe("non_alcoholic");
    expect(parseStyle("lila")).toBe("invalid");
  });
});

describe("splitHeader", () => {
  it("hittar rubrikraden som första icke-tomma rad", () => {
    const { header, body } = splitHeader([["", ""], ["SKU", "Namn"], ["A1", "Vin"]]);
    expect(header).toEqual(["SKU", "Namn"]);
    expect(body).toEqual([{ row: 3, cells: ["A1", "Vin"] }]);
  });
});

describe("parseRows", () => {
  const table = [
    ["Artikelnummer", "Namn", "Stil", "Pris flaska", "Glaspris", "På glas", "Fyllighet", "Druvor", "Antal flaskor"],
    ["V100", "Nytt vin", "Rött", "540 kr", "125,50", "ja", "3", "Gamay, Pinot", "6"],
    ["", "", "", "", "", "", "", "", ""],
    ["V100", "Dubbel", "Rött", "500", "", "", "", "", ""],
    ["", "Utan SKU", "Vitt", "400", "", "", "", "", ""],
    ["V101", "Fel", "lila", "abc", "", "kanske", "7", "", ""],
  ];
  const mapping = autoMapping(table[0]);
  const rows = parseRows(splitHeader(table).body, mapping);

  it("hoppar över tomma rader och tolkar värden", () => {
    expect(rows).toHaveLength(4);
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].data).toMatchObject({
      pos_sku: "V100", name: "Nytt vin", style: "red", bottle_price_inc_vat: 540, glass_price_inc_vat: 125.5,
      is_by_the_glass: true, body: 3, grapes: ["Gamay", "Pinot"], add_bottles: 6,
    });
  });
  it("markerar dubbletter, saknat artikelnummer och ogiltiga värden", () => {
    expect(rows[1].errors).toContain("Dubblett i filen");
    expect(rows[2].errors).toContain("Artikelnummer saknas");
    expect(rows[3].errors.length).toBeGreaterThanOrEqual(4);
    expect(rows[1].row).toBe(4);
  });
});

describe("diffRows", () => {
  it("skiljer på nya, uppdaterade och felaktiga rader och visar bara ändrade fält", () => {
    const parsed = [
      { row: 2, data: { pos_sku: "NEW", name: "Nytt", style: "red" as const, bottle_price_inc_vat: 500 }, errors: [] },
      { row: 3, data: { pos_sku: "OLD", name: "Samma namn", bottle_price_inc_vat: 450, add_bottles: 3 }, errors: [] },
      { row: 4, data: { pos_sku: "NEW2", name: "Utan pris" }, errors: [] },
      { row: 5, data: { pos_sku: "BAD" }, errors: ["Ogiltig stil"] },
    ];
    const existing = new Map([["OLD", { name: "Samma namn", bottle_price_inc_vat: 400, is_active: true }]]);
    const preview = diffRows(parsed, existing);
    expect(preview.map((p) => p.status)).toEqual(["new", "update", "error", "error"]);
    expect(preview[1].changes).toEqual(["Flaskpris 400 → 450 kr"]);
    expect(preview[1].addBottles).toBe(3);
    expect(preview[2].errors).toContain("Nytt vin kräver namn, stil och flaskpris");
  });
});

describe("granskningsfynd", () => {
  it("tvetydiga rubriker som Pris och Lager matchas inte automatiskt", () => {
    expect(matchHeader("Pris")).toBeNull();
    expect(matchHeader("Lager")).toBeNull();
    expect(matchHeader("Antal")).toBeNull();
  });

  it("hoppar över en titelrad ovanför rubrikerna", () => {
    const { header, headerRow, body } = splitHeader([
      ["Prislista Vinkompaniet 2027", "", ""],
      ["", "", ""],
      ["Artikelnummer", "Namn", "Pris flaska"],
      ["A1", "Vin", "500"],
    ]);
    expect(header).toEqual(["Artikelnummer", "Namn", "Pris flaska"]);
    expect(headerRow).toBe(3);
    expect(body).toEqual([{ row: 4, cells: ["A1", "Vin", "500"] }]);
  });

  it("formaterar datumceller från Excel", () => {
    const { body } = splitHeader([["SKU", "Namn"], [new Date(Date.UTC(2021, 0, 1)), "X"]]);
    expect(body[0].cells[0]).toBe("2021-01-01");
  });

  it("På glas kräver glaspris och flaskstorlek måste vara över 0", () => {
    const existing = new Map([["OLD", { name: "Gammalt", is_by_the_glass: false, glass_price_inc_vat: null }]]);
    const out = diffRows([
      { row: 2, data: { pos_sku: "N1", name: "Nytt", style: "red" as const, bottle_price_inc_vat: 500, is_by_the_glass: true }, errors: [] },
      { row: 3, data: { pos_sku: "OLD", is_by_the_glass: true }, errors: [] },
      { row: 4, data: { pos_sku: "N2", name: "Nytt", style: "red" as const, bottle_price_inc_vat: 500, bottle_size_cl: 0 }, errors: [] },
      { row: 5, data: { pos_sku: "N3", name: "Nytt", style: "red" as const, bottle_price_inc_vat: 500, glass_price_inc_vat: 120 }, errors: [] },
    ], existing);
    expect(out.map((r) => r.status)).toEqual(["error", "error", "error", "new"]);
    expect(out[0].errors).toContain("På glas kräver glaspris");
    expect(out[1].errors).toContain("På glas kräver glaspris");
    expect(out[2].errors[0]).toMatch(/Flaskstorlek/);
  });

  it("visar gammalt och nytt värde för priser", () => {
    const out = diffRows([{ row: 2, data: { pos_sku: "OLD", bottle_price_inc_vat: 550 }, errors: [] }],
      new Map([["OLD", { bottle_price_inc_vat: 520 }]]));
    expect(out[0].changes).toEqual(["Flaskpris 520 → 550 kr"]);
  });

  it("översätter databasens radnummer till kalkylarkets rad", () => {
    expect(mapRpcError("Rad 2: något gick fel", [5, 9, 12])).toBe("Rad 9: något gick fel");
    expect(mapRpcError("Behörighet saknas", [5])).toBe("Behörighet saknas");
  });

  it("läser Windows-1252 när filen inte är UTF-8", () => {
    const latin1 = new Uint8Array([0x52, 0xf6, 0x74, 0x74]); // "Rött" i Windows-1252
    expect(decodeText(latin1.buffer)).toBe("Rött");
    expect(decodeText(new TextEncoder().encode("Rosé").buffer)).toBe("Rosé");
  });
});
