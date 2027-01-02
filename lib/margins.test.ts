import { describe, expect, it } from "vitest";
import { formatKr, formatPercent, formatPoints, marginTone, parseOverview, resolvePeriod, sortAssortment } from "./margins";

const TODAY = "2026-12-31"; // en torsdag

describe("resolvePeriod", () => {
  it("förvalt är denna vecka med måndag som första dag", () => {
    expect(resolvePeriod({}, TODAY)).toEqual({ preset: "this_week", from: "2026-12-28", to: "2026-12-31" });
  });
  it("förra veckan", () => {
    expect(resolvePeriod({ period: "last_week" }, TODAY)).toMatchObject({ from: "2026-12-21", to: "2026-12-27" });
  });
  it("denna och förra månaden", () => {
    expect(resolvePeriod({ period: "this_month" }, TODAY)).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(resolvePeriod({ period: "last_month" }, TODAY)).toMatchObject({ from: "2026-11-01", to: "2026-11-30" });
    expect(resolvePeriod({ period: "last_month" }, "2026-03-15")).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("senaste 30 dagarna räknar med idag", () => {
    expect(resolvePeriod({ period: "last_30" }, TODAY)).toMatchObject({ from: "2026-12-02", to: "2026-12-31" });
  });
  it("en söndag hör till veckan som började i måndags", () => {
    expect(resolvePeriod({}, "2027-01-03")).toMatchObject({ from: "2026-12-28", to: "2027-01-03" });
  });
  it("valfria datum", () => {
    expect(resolvePeriod({ from: "2026-10-01", to: "2026-10-31" }, TODAY)).toEqual({ preset: "custom", from: "2026-10-01", to: "2026-10-31" });
  });
  it("omvända, ogiltiga eller för långa perioder faller tillbaka på denna vecka", () => {
    expect(resolvePeriod({ from: "2026-10-31", to: "2026-10-01" }, TODAY).preset).toBe("this_week");
    expect(resolvePeriod({ from: "2026-13-01", to: "2026-12-01" }, TODAY).preset).toBe("this_week");
    expect(resolvePeriod({ from: "nej", to: "2026-12-01" }, TODAY).preset).toBe("this_week");
    expect(resolvePeriod({ from: "2024-01-01", to: "2026-12-01" }, TODAY).preset).toBe("this_week");
    expect(resolvePeriod({ period: "okänd" }, TODAY).preset).toBe("this_week");
  });
});

describe("format", () => {
  it("procent med komma och tom marginal som streck", () => {
    expect(formatPercent(0.7061)).toBe("70,6 %");
    expect(formatPercent(null)).toBe("–");
  });
  it("procentenheter med tecken", () => {
    expect(formatPoints(0.021)).toBe("+2,1 p.e.");
    expect(formatPoints(-0.0349)).toBe("−3,5 p.e.");
    expect(formatPoints(null)).toBe("–");
  });
  it("kronor i hela kronor", () => {
    expect(formatKr(16630.4)).toMatch(/^16\s630 kr$/);
    expect(formatKr(-620)).toMatch(/^−620 kr$/);
  });
});

describe("marginTone", () => {
  it("grön vid eller över målet, röd under, ingen utan värde", () => {
    expect(marginTone(0.73, 0.73)).toBe("good");
    expect(marginTone(0.7299, 0.73)).toBe("bad");
    expect(marginTone(null, 0.73)).toBe("none");
  });
});

describe("parseOverview", () => {
  it("gör om numeriska fält och behåller null", () => {
    const o = parseOverview({
      period: { from: "2026-12-28", to: "2026-12-31" },
      target_margin: "0.730",
      current: { revenue_ex_vat: 500, cogs_ex_vat: 130, theoretical_profit: 370, spoilage_cost: 150, tasting_cost: 30, count_variance: -50, actual_profit: 140, theoretical_margin: 0.74, actual_margin: 0.28, unpriced_sales: 1, sales_count: 3 },
      previous: { revenue_ex_vat: 0, cogs_ex_vat: 0, theoretical_profit: 0, spoilage_cost: 0, tasting_cost: 0, count_variance: 0, actual_profit: 0, theoretical_margin: null, actual_margin: null, unpriced_sales: 0, sales_count: 0 },
      wines_missing_cost: 1,
      variance_by_wine: [],
      assortment: [],
      weekly: [{ week_start: "2026-12-28", revenue_ex_vat: 500, theoretical_margin: 0.74, actual_margin: 0.28 }],
    });
    expect(o.targetMargin).toBe(0.73);
    expect(o.previous.actual_margin).toBeNull();
    expect(o.weekly).toHaveLength(1);
  });
});

describe("sortAssortment", () => {
  const rows = [
    { name: "B", profit: 100, revenue_ex_vat: 300, margin: 0.33, cl_sold: 75, stock_value: 0, days_since_sale: 1 },
    { name: "A", profit: 300, revenue_ex_vat: 400, margin: 0.75, cl_sold: 30, stock_value: 2000, days_since_sale: null },
  ];
  it("förvalt efter bruttovinst, störst först", () => {
    expect(sortAssortment(rows, undefined).map((r) => r.name)).toEqual(["A", "B"]);
  });
  it("sålt i cl och namn", () => {
    expect(sortAssortment(rows, "sold").map((r) => r.name)).toEqual(["B", "A"]);
    expect(sortAssortment(rows, "name").map((r) => r.name)).toEqual(["A", "B"]);
  });
  it("dagar sedan försäljning: aldrig sålt först", () => {
    expect(sortAssortment(rows, "idle").map((r) => r.name)).toEqual(["A", "B"]);
  });
});
