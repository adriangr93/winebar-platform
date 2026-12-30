import { z } from "zod";

// Delad logik för bokningen. Tider och datum räknas i barens tidszon.
export const VENUE_TZ = "Europe/Stockholm";

export function todayIn(tz: string = VENUE_TZ, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function nowTimeIn(tz: string = VENUE_TZ, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDateSv(isoDate: string): string {
  return new Intl.DateTimeFormat("sv-SE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${isoDate}T12:00:00Z`));
}

export function formatTime(t: string): string {
  return t.slice(0, 5);
}

export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));

// Dolt fält ifyllt, eller formuläret skickat inom 3 sekunder: troligen en robot.
export function isLikelyBot({ honeypot, startedAt, now }: { honeypot: string; startedAt: number; now: number }): boolean {
  if (honeypot.trim() !== "") return true;
  if (!Number.isFinite(startedAt)) return true;
  return now - startedAt < 3_000;
}

export const bookingSchema = z.object({
  date: z.string().refine(isIsoDate, "Välj ett datum"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Välj en tid"),
  party: z.coerce.number().int("Välj antal gäster").min(1, "Välj antal gäster").max(20, "Ring oss för större sällskap"),
  zone: z.enum(["indoor", "outdoor", ""]).transform((z) => (z === "" ? null : z)),
  name: z.string().trim().min(1, "Fyll i ditt namn").max(100, "Högst 100 tecken"),
  email: z.string().trim().toLowerCase().max(254, "För lång e-postadress").email("Fyll i en giltig e-postadress"),
  phone: z.string().trim().min(1, "Fyll i ditt telefonnummer").max(30, "För långt telefonnummer"),
  notes: z.string().trim().max(500, "Högst 500 tecken").transform((s) => (s === "" ? null : s)),
});

export type BookingInput = z.infer<typeof bookingSchema>;
export type BookingErrors = Partial<Record<keyof BookingInput, string>>;

export function parseBookingForm(fd: FormData):
  | { success: true; data: BookingInput }
  | { success: false; errors: BookingErrors } {
  const raw = Object.fromEntries(
    (["date", "time", "party", "zone", "name", "email", "phone", "notes"] as const).map((k) => [k, String(fd.get(k) ?? "")]),
  );
  const r = bookingSchema.safeParse(raw);
  if (r.success) return { success: true, data: r.data };
  const errors: BookingErrors = {};
  for (const issue of r.error.issues) {
    const k = issue.path[0] as keyof BookingInput;
    errors[k] ??= issue.message;
  }
  return { success: false, errors };
}

export const STATUS_SV = {
  confirmed: "Bekräftad",
  waitlist: "Väntelista",
  seated: "Till bords",
  cancelled: "Avbokad",
  no_show: "Uteblev",
} as const;

const optional = z.string().trim().transform((s) => (s === "" ? null : s));

export const staffBookingSchema = z.object({
  date: z.string().refine(isIsoDate, "Välj ett datum"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Välj en tid"),
  party: z.coerce.number().int("Ange antal").min(1, "Ange antal").max(20, "Högst 20"),
  name: z.string().trim().min(1, "Fyll i namn").max(100, "Högst 100 tecken"),
  email: optional.pipe(z.string().email("Ogiltig e-post").max(254).nullable()),
  phone: optional.pipe(z.string().max(30, "För långt").nullable()),
  notes: optional.pipe(z.string().max(500, "Högst 500 tecken").nullable()),
  table_id: optional.pipe(z.string().uuid("Välj bord").nullable()),
  status: z.enum(["confirmed", "seated"]),
});
export type StaffBookingInput = z.infer<typeof staffBookingSchema>;

// Walk-in: tiden är nu, status Till bords, och namnet får vara tomt.
export function parseStaffBookingForm(fd: FormData, nowTime: string):
  | { success: true; data: StaffBookingInput }
  | { success: false; errors: Partial<Record<keyof StaffBookingInput, string>> } {
  const get = (k: string) => String(fd.get(k) ?? "");
  const walkIn = get("walk_in") === "on";
  const raw = {
    date: get("date"),
    time: walkIn ? nowTime : get("time"),
    party: get("party"),
    name: walkIn && get("name").trim() === "" ? "Walk-in" : get("name"),
    email: get("email"),
    phone: get("phone"),
    notes: get("notes"),
    table_id: get("table_id"),
    status: walkIn ? "seated" : "confirmed",
  };
  const r = staffBookingSchema.safeParse(raw);
  if (r.success) return { success: true, data: r.data };
  const errors: Partial<Record<keyof StaffBookingInput, string>> = {};
  for (const i of r.error.issues) errors[i.path[0] as keyof StaffBookingInput] ??= i.message;
  return { success: false, errors };
}

// Barens telefonnummer för "ring oss", från miljövariabeln NEXT_PUBLIC_VENUE_PHONE.
export function venuePhone(): string | null {
  const p = process.env.NEXT_PUBLIC_VENUE_PHONE?.trim();
  return p ? p : null;
}
