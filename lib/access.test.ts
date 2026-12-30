import { describe, expect, it } from "vitest";
import { accessFor, canOpen } from "./access";

describe("accessFor", () => {
  it("ger none utan profil eller för inaktiv profil", () => {
    expect(accessFor(null)).toBe("none");
    expect(accessFor({ role: "admin", is_active: false })).toBe("none");
  });
  it("ger rollen för aktiva profiler", () => {
    expect(accessFor({ role: "staff", is_active: true })).toBe("staff");
    expect(accessFor({ role: "admin", is_active: true })).toBe("admin");
  });
});

describe("canOpen", () => {
  it("släpper bara in admin i vinregistret", () => {
    expect(canOpen("/admin/wines", "staff")).toBe(false);
    expect(canOpen("/admin/wines/new", "admin")).toBe(true);
    expect(canOpen("/admin/wines", "none")).toBe(false);
  });
  it("släpper in personal i övriga adminsidor", () => {
    expect(canOpen("/admin/bookings", "staff")).toBe(true);
    expect(canOpen("/admin/bookings", "none")).toBe(false);
  });
});
