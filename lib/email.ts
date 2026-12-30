import { formatDateSv, formatTime } from "./booking";

// Bekräftelsemejl via Resends REST-API. Kastar aldrig: bokningen är redan sparad,
// och ett mejlfel får inte se ut som ett bokningsfel för gästen.

export type MailBooking = {
  booking_date: string;
  start_time: string;
  party_size: number;
  status: "confirmed" | "waitlist" | "seated" | "cancelled" | "no_show";
  cancel_token: string;
};

export function bookingEmail(b: MailBooking, siteUrl: string): { subject: string; text: string } {
  const when = `${formatDateSv(b.booking_date)} ${formatTime(b.start_time)}`;
  const cancel = `${siteUrl.replace(/\/$/, "")}/book/cancel/${b.cancel_token}`;
  const people = `${b.party_size} ${b.party_size === 1 ? "person" : "personer"}`;
  if (b.status === "waitlist") {
    return {
      subject: `Väntelista ${when}`,
      text: [
        "Hej!",
        "",
        `Du står på väntelistan för ${when}, ${people}. Just nu finns inget bord ledigt.`,
        "Vi hör av oss om ett bord blir ledigt. Du behöver inte göra något.",
        "",
        `Vill du lämna väntelistan: ${cancel}`,
        "",
        "Välkommen!",
        "Vinbaren, Kyrkogatan 25, Göteborg",
      ].join("\n"),
    };
  }
  return {
    subject: `Bokning ${when}`,
    text: [
      "Hej!",
      "",
      `Ditt bord är bokat ${when}, ${people}.`,
      "",
      `Kan du inte komma? Avboka här: ${cancel}`,
      "",
      "Välkommen!",
      "Vinbaren, Kyrkogatan 25, Göteborg",
    ].join("\n"),
  };
}

export async function sendBookingEmail(b: MailBooking, to: string): Promise<{ sent: true } | { sent: false; reason: string }> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const { subject, text } = bookingEmail(b, siteUrl);
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[mejl, ej skickat: RESEND_API_KEY saknas] till ${to}: ${subject}\n${text}`);
    return { sent: false, reason: "no_api_key" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.BOOKING_FROM_EMAIL || "bokning@example.se", to: [to], subject, text }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      console.error(`Resend svarade ${res.status}: ${await res.text().catch(() => "")}`);
      return { sent: false, reason: `http_${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    console.error("Kunde inte skicka mejl:", err);
    return { sent: false, reason: "network" };
  }
}
