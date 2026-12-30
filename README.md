# winebar-platform

En slimmad plattform för en kvällsöppen vinbar: QR-vinlista, bordsbokning med väntelista, vinlager och inventering samt en marginalöversikt.

Plattformen **ersätter inte** kassasystem, kortinlösen, bokföring, lön eller personalliggare. Den är ett stöd vid sidan av kassan och får aldrig vara en flaskhals för försäljningen.

**Stack:** Next.js (App Router, TypeScript), Tailwind CSS, shadcn/ui, Supabase (PostgreSQL, Auth, RLS, Realtime), Resend, Vercel.

## Läget just nu

Första steget är klart: databasen och mappstrukturen. Inget gränssnitt är byggt än.

- `supabase/migrations/0001_initial_schema.sql`: tabeller, enums, index, triggers, RLS och alla RPC:er
- `supabase/tests/`: pgTAP-tester (72 st)
- `app/`, `lib/`, `components/`: mappstruktur med en README per mapp som beskriver vad som ska byggas där
- `docs/superpowers/specs/`: designen, `docs/drift.md`: driftmanual

## Så hänger det ihop

All affärslogik ligger i databasen som SQL-funktioner, så den fungerar likadant från appen, kassans webhook eller manuellt i Supabase Studio.

| Funktion | Vem | Vad |
|---|---|---|
| `create_booking` | gäst | väljer minsta lediga bokningsbara bord eller sätter på väntelista |
| `get_booking_by_token`, `cancel_booking_by_token` | gäst | avbokningslänken i mejlet |
| `staff_create_booking` | personal | telefon, walk-in, stora sällskap. Följer inte reglerna men dubbelbokar aldrig |
| `record_glass_sale` | kassa/personal | drar 15 cl (eller 7,5 cl), öppnar ny flaska automatiskt |
| `record_bottle_sale`, `record_pos_refund` | kassa/personal | flaskförsäljning och returer |
| `record_stock_movement` | personal | inleverans, svinn, personalprovning, justering |
| `submit_inventory_count` | personal | månadsinventering med värderad avvikelse |
| `anonymize_old_bookings` | pg_cron | GDPR-gallring varje natt |

Roller: gäst (ingen inloggning), `staff` och `admin` (tabellen `staff_profiles`). Bara admin ser inköpspriser och marginaler.

## Kom igång lokalt

Kräver Docker och Node 20+.

```bash
npx supabase start             # startar lokal Supabase, kör migrationen och seed.sql
scripts/test-db.sh             # kör pgTAP-testerna
cp .env.example .env.local     # fyll i nycklarna som `supabase start` skriver ut
```

Generera TypeScript-typer: `npx supabase gen types typescript --local > lib/types/database.ts`

## Driftsätta

1. Skapa ett Supabase-projekt i en EU-region (Stockholm om möjligt) och kör `npx supabase link` och `npx supabase db push`.
2. Aktivera pg_cron om gallringsjobbet inte skapades (se `docs/drift.md`).
3. Koppla repot till Vercel och lägg in miljövariablerna från `.env.example`.
4. Sätt upp backupen enligt `docs/drift.md`.
