import { describe, expect, it } from "vitest";
import { addDays, bookingSchema, formatDateSv, formatTime, isLikelyBot, parseBookingForm, parseStaffBookingForm, todayIn } from "./booking";

describe("datum och tid", () => {
  it("räknar dagens datum i Stockholm, inte UTC", () => {
    expect(todayIn("Europe/Stockholm", new Date("2026-12-30T23:30:00Z"))).toBe("2026-12-31");
    expect(todayIn("Europe/Stockholm", new Date("2026-06-30T21:59:00Z"))).toBe("2026-06-30");
  });
  it("lägger till dagar", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("formaterar på svenska", () => {
    expect(formatDateSv("2027-01-08")).toBe("fredag 8 januari");
    expect(formatTime("19:30:00")).toBe("19:30");
  });
});

describe("spamskydd", () => {
  it("fångar ifyllt dolt fält och för snabb ifyllnad", () => {
    const now = 1_000_000;
    expect(isLikelyBot({ honeypot: "http://spam", startedAt: now - 60_000, now })).toBe(true);
    expect(isLikelyBot({ honeypot: "", startedAt: now - 1_000, now })).toBe(true);
    expect(isLikelyBot({ honeypot: "", startedAt: Number.NaN, now })).toBe(true);
    expect(isLikelyBot({ honeypot: "", startedAt: now - 20_000, now })).toBe(false);
  });
});

describe("bokningsformuläret", () => {
  const base = { date: "2027-01-08", time: "19:30", party: "2", zone: "indoor", name: " Anna ", email: "Anna@Example.se ", phone: "070-123 45 67", notes: "" };
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

  it("godkänner en giltig bokning och trimmar", () => {
    const r = parseBookingForm(fd(base));
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data).toMatchObject({ name: "Anna", email: "anna@example.se", party: 2, zone: "indoor", notes: null });
    }
  });
  it("ger svenska fel per fält", () => {
    const r = parseBookingForm(fd({ ...base, name: "", email: "nej", phone: "", time: "kväll" }));
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.errors.name).toBe("Fyll i ditt namn");
      expect(r.errors.email).toBe("Fyll i en giltig e-postadress");
      expect(r.errors.phone).toBe("Fyll i ditt telefonnummer");
      expect(r.errors.time).toBeDefined();
    }
  });
  it("zon är valfri", () => {
    expect(bookingSchema.safeParse({ ...base, party: 2, zone: "" }).success).toBe(true);
  });
});


describe("personalens bokning", () => {
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  it("telefonbokning kräver namn, datum, tid och antal men inte e-post", () => {
    const r = parseStaffBookingForm(fd({ date: "2027-01-08", time: "19:00", party: "10", name: "Stora sällskapet", phone: "", email: "", notes: "", table_id: "", walk_in: "" }), "20:12");
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ party: 10, email: null, phone: null, table_id: null, status: "confirmed", time: "19:00" });
  });
  it("walk-in får tiden nu och status till bords", () => {
    const r = parseStaffBookingForm(fd({ date: "2027-01-08", time: "", party: "2", name: "", phone: "", email: "", notes: "", table_id: "00000000-0000-4000-8000-000000000001", walk_in: "on" }), "20:12");
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ time: "20:12", status: "seated", name: "Walk-in", table_id: "00000000-0000-4000-8000-000000000001" });
  });
  it("ogiltig e-post ger fel", () => {
    const r = parseStaffBookingForm(fd({ date: "2027-01-08", time: "19:00", party: "2", name: "A", phone: "", email: "x", notes: "", table_id: "", walk_in: "" }), "20:12");
    expect(r.success).toBe(false);
  });
});
