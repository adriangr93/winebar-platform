import { describe, expect, it } from "vitest";
import { grossMargin, parseWineForm } from "./wines";

describe("grossMargin", () => {
  it("räknar TG på flaska och glas exkl. moms", () => {
    expect(grossMargin(500, 100, 0.25)).toBeCloseTo(0.75);
    expect(grossMargin(125, 100, 0.25, 15, 75)).toBeCloseTo(0.8);
  });
  it("ger null utan kostnad eller pris", () => {
    expect(grossMargin(500, null, 0.25)).toBeNull();
    expect(grossMargin(null, 100, 0.25)).toBeNull();
  });
});

function form(over: Record<string, string> = {}) {
  const base: Record<string, string> = { pos_sku: "V010", name: "Testvin", style: "red", bottle_price_inc_vat: "540", is_active: "on" };
  const fd = new FormData();
  Object.entries({ ...base, ...over }).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

describe("parseWineForm", () => {
  it("tolkar ett giltigt formulär", () => {
    const r = parseWineForm(form({ grapes: "Gamay, Pinot Noir ,", glass_price_inc_vat: "125,50", is_by_the_glass: "on", body: "3" }));
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.grapes).toEqual(["Gamay", "Pinot Noir"]);
    expect(r.data.glass_price_inc_vat).toBe(125.5);
    expect(r.data.is_by_the_glass).toBe(true);
    expect(r.data.body).toBe(3);
    expect(r.data.sweetness).toBeNull();
    expect(r.data.vintage).toBeNull();
    expect(r.data.purchase_price_ex_vat).toBeNull();
  });
  it("kräver glaspris när vinet säljs på glas", () => {
    const r = parseWineForm(form({ is_by_the_glass: "on" }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.errors.glass_price_inc_vat).toBe("Ange glaspris när vinet säljs på glas");
  });
  it("avvisar årgång 1899, smakprofil 0 och saknat artikelnummer", () => {
    const r = parseWineForm(form({ vintage: "1899", body: "0", pos_sku: " " }));
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.errors.vintage).toBeDefined();
      expect(r.errors.body).toBeDefined();
      expect(r.errors.pos_sku).toBe("Artikelnummer krävs");
    }
  });
});
