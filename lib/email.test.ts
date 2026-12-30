import { afterEach, describe, expect, it, vi } from "vitest";
import { bookingEmail, sendBookingEmail } from "./email";

const booking = { booking_date: "2027-01-08", start_time: "19:30:00", party_size: 2, status: "confirmed" as const, cancel_token: "abc-123" };

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("bookingEmail", () => {
  it("bekräftelse innehåller datum, tid, antal och avbokningslänk", () => {
    const m = bookingEmail(booking, "https://vinbar.se");
    expect(m.subject).toBe("Bokning fredag 8 januari 19:30");
    expect(m.text).toContain("2 personer");
    expect(m.text).toContain("https://vinbar.se/book/cancel/abc-123");
  });
  it("väntelistan sägs tydligt", () => {
    const m = bookingEmail({ ...booking, status: "waitlist" }, "https://vinbar.se");
    expect(m.subject).toContain("Väntelista");
    expect(m.text).toContain("inget bord");
  });
});

describe("sendBookingEmail", () => {
  it("utan API-nyckel loggas mejlet och inget skickas", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await sendBookingEmail(booking, "anna@example.se")).toEqual({ sent: false, reason: "no_api_key" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });
  it("fel svar från Resend kastar inte", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("BOOKING_FROM_EMAIL", "bokning@vinbar.se");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nej", { status: 500 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendBookingEmail(booking, "anna@example.se")).toEqual({ sent: false, reason: "http_500" });
  });
  it("nätverksfel kastar inte", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await sendBookingEmail(booking, "anna@example.se")).sent).toBe(false);
  });
  it("skickar till Resend med nyckeln", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("BOOKING_FROM_EMAIL", "bokning@vinbar.se");
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendBookingEmail(booking, "anna@example.se")).toEqual({ sent: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_test");
    expect(JSON.parse(init.body).to).toEqual(["anna@example.se"]);
  });
});
