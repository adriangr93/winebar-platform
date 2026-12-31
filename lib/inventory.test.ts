import { describe, expect, it } from "vitest";
import {
  draftRowToCount, formatChangeCl, formatStock, fractionToCl, parseCountRows, parseDeliveryForm,
  parseMovementForm, stockLevel, stockValue, varianceCl,
} from "./inventory";

const W = "00000000-0000-4000-8000-000000000001";
const W2 = "00000000-0000-4000-8000-000000000002";

function form(fields: Record<string, string>) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

describe("parseMovementForm", () => {
  it("inleverans i hela flaskor", () => {
    expect(parseMovementForm(form({ wine_id: W, type: "restock", bottles: "6" }))).toEqual({
      success: true, data: { wineId: W, type: "restock", bottles: 6, cl: 0, note: null },
    });
  });
  it("inleverans med cl eller halva flaskor nekas", () => {
    expect(parseMovementForm(form({ wine_id: W, type: "restock", bottles: "1", cl: "20" })).success).toBe(false);
    expect(parseMovementForm(form({ wine_id: W, type: "restock", bottles: "1,5" })).success).toBe(false);
  });
  it("svinn kräver orsak och sparar den i noteringen", () => {
    expect(parseMovementForm(form({ wine_id: W, type: "spoilage", cl: "40" })).success).toBe(false);
    const r = parseMovementForm(form({ wine_id: W, type: "spoilage", cl: "40,5", reason: "Korkat", note: "bord 4" }));
    expect(r).toEqual({ success: true, data: { wineId: W, type: "spoilage", bottles: 0, cl: 40.5, note: "Korkat: bord 4" } });
  });
  it("provning kräver ingen orsak", () => {
    expect(parseMovementForm(form({ wine_id: W, type: "staff_tasting", cl: "7.5" }))).toMatchObject({ success: true, data: { cl: 7.5 } });
  });
  it("justering minus ger negativa mängder och kräver orsak", () => {
    expect(parseMovementForm(form({ wine_id: W, type: "manual_adjustment", bottles: "1", direction: "minus" })).success).toBe(false);
    expect(parseMovementForm(form({ wine_id: W, type: "manual_adjustment", bottles: "1", cl: "10", direction: "minus", note: "felräknat" }))).toMatchObject({
      success: true, data: { bottles: -1, cl: -10, note: "felräknat" },
    });
  });
  it("tomma mängder, okänd typ och ogiltigt vin nekas", () => {
    expect(parseMovementForm(form({ wine_id: W, type: "staff_tasting" })).success).toBe(false);
    expect(parseMovementForm(form({ wine_id: W, type: "pos_sale_glass", cl: "15" })).success).toBe(false);
    expect(parseMovementForm(form({ wine_id: "x", type: "restock", bottles: "1" })).success).toBe(false);
    expect(parseMovementForm(form({ wine_id: W, type: "spoilage", bottles: "-1", reason: "Korkat" })).success).toBe(false);
  });
});

describe("parseDeliveryForm", () => {
  it("tar med ifyllda rader och hoppar över tomma", () => {
    const r = parseDeliveryForm(form({ [`bottles_${W}`]: "6", [`bottles_${W2}`]: "", note: " Följesedel 12 " }));
    expect(r).toEqual({ success: true, data: { rows: [{ wine_id: W, bottles: 6 }], note: "Följesedel 12" } });
  });
  it("nekar tom leverans och halva flaskor", () => {
    expect(parseDeliveryForm(form({ [`bottles_${W}`]: "" })).success).toBe(false);
    expect(parseDeliveryForm(form({ [`bottles_${W}`]: "2,5" })).success).toBe(false);
  });
});

describe("inventering", () => {
  it("andel av flaskan omräknas efter flaskstorlek", () => {
    expect(fractionToCl(0.25, 75)).toBe(18.8);
    expect(fractionToCl(0.5, 150)).toBe(75);
  });
  it("utkastrad blir räknad rad med andel + cl", () => {
    expect(draftRowToCount(W, { bottles: "4", fraction: 0.5, cl: "10" }, 75)).toEqual({ wine_id: W, counted_bottles: 4, counted_open_cl: 47.5 });
    expect(draftRowToCount(W, { bottles: "0", fraction: null, cl: "" }, 75)).toEqual({ wine_id: W, counted_bottles: 0, counted_open_cl: 0 });
  });
  it("tom eller felaktig rad skickas inte", () => {
    expect(draftRowToCount(W, undefined, 75)).toBe("empty");
    expect(draftRowToCount(W, { bottles: "", fraction: 0.5, cl: "" }, 75)).toBe("empty");
    expect(draftRowToCount(W, { bottles: "2,5", fraction: null, cl: "" }, 75)).toBe("invalid");
    expect(draftRowToCount(W, { bottles: "2", fraction: null, cl: "-5" }, 75)).toBe("invalid");
  });
  it("parseCountRows validerar och nekar dubbletter", () => {
    expect(parseCountRows([{ wine_id: W, counted_bottles: 2, counted_open_cl: 18.75 }])).toEqual({
      success: true, data: [{ wine_id: W, counted_bottles: 2, counted_open_cl: 18.8 }],
    });
    expect(parseCountRows([]).success).toBe(false);
    expect(parseCountRows([{ wine_id: W, counted_bottles: 1, counted_open_cl: 0 }, { wine_id: W, counted_bottles: 1, counted_open_cl: 0 }]).success).toBe(false);
    expect(parseCountRows([{ wine_id: W, counted_bottles: -1, counted_open_cl: 0 }]).success).toBe(false);
  });
  it("avvikelse i cl", () => {
    expect(varianceCl({ bottles: 5, openCl: 10 }, { bottles: 4, openCl: 30 }, 75)).toBe(-55);
  });
});

describe("visning", () => {
  it("formaterar saldo och förändring", () => {
    expect(formatStock(3, 40)).toBe("3 fl + 40 cl");
    expect(formatStock(3, 0)).toBe("3 fl");
    expect(formatStock(0, -10)).toBe("0 fl − 10 cl");
    expect(formatChangeCl(450, 75)).toBe("+6 fl");
    expect(formatChangeCl(-15, 75)).toBe("−15 cl");
    expect(formatChangeCl(-95, 75)).toBe("−1 fl −20 cl");
    expect(formatChangeCl(7.5, 75)).toBe("+7,5 cl");
  });
  it("saldonivå och lagervärde", () => {
    expect(stockLevel({ stock_bottles_sealed: 0, is_sold_out: true }, 3)).toBe("out");
    expect(stockLevel({ stock_bottles_sealed: 2, is_sold_out: false }, 3)).toBe("low");
    expect(stockLevel({ stock_bottles_sealed: 3, is_sold_out: false }, 3)).toBe("ok");
    expect(stockValue(2, 37.5, 75, 100)).toBe(250);
    expect(stockValue(2, -10, 75, 100)).toBe(200);
  });
});
