# winebar-platform

En slimmad plattform för en kvällsöppen vinbar: QR-vinlista, bordsbokning med väntelista, vinlager och inventering samt en marginalöversikt.

Plattformen **ersätter inte** kassasystem, kortinlösen, bokföring, lön eller personalliggare. Den är ett stöd vid sidan av kassan och får aldrig vara en flaskhals för försäljningen.

**Stack:** Next.js (App Router, TypeScript), Tailwind CSS, shadcn/ui, Supabase (PostgreSQL, Auth, RLS, Realtime), Resend, Vercel.

## Läget just nu

Klart: databasen, vinlistan, vinregistret, bordsbokningen och lagret med inventering. Nästa del är marginalöversikten.

| Sida | Vem | Vad |
|---|---|---|
| `/menu` | gäst (QR-koden) | vinlistan per stil, filter, smakprofil |
| `/menu/guide` | gäst | tre frågor som ger 2–3 förslag på glas |
| `/book` | gäst | lediga tider för valt datum och sällskap, väntelista på fulla tider, bekräftelsemejl |
| `/book/cancel/<token>` | gäst | avbokning från länken i mejlet (bara med knappen) |
| `/integritet` | gäst | integritetspolicy för bokningen |
| `/admin/bookings` | personal, ägare | kvällens bokningar: till bords, uteblev, avboka, flytta bord, väntelista, telefonbokning och walk-in, live |
| `/admin/inventory` | personal, ägare | saldo per vin, inleverans, svinn, provning och justering. Ägaren ser lagervärdet |
| `/admin/inventory/[id]` | personal, ägare | ett vins lagerhistorik |
| `/admin/inventory/inleverans` | personal, ägare | leverans med flera viner, sparas i en transaktion |
| `/admin/inventory/count` | personal, ägare | månadsinventering med utkast i webbläsaren. Ägaren ser avvikelsen i kronor |
| `/login` | personal, ägare | inloggning med e-post och lösenord |
| `/admin/wines` | ägare | vinregistret: sök, skapa, ändra, lägg till flaskor, dölj/visa |
| `/admin/wines/import` | ägare | importera viner från Excel (.xlsx) eller CSV med förhandsvisning |

- `supabase/migrations/`: tabeller, enums, index, triggers, RLS och alla RPC:er
- `supabase/tests/`: pgTAP-tester för databasen (117 st)
- `lib/**/*.test.ts`: enhetstester (Vitest), `e2e/`: webbläsartester (Playwright)
- `docs/superpowers/specs/`: designen, `docs/drift.md`: driftmanual

### Importfilen

Första raden ska vara rubriker. Kolumnerna känns igen på svenska och engelska namn (t.ex. "Artikelnummer"/"SKU", "Pris flaska", "Inköpspris", "Antal flaskor") och kan ändras på sidan innan något sparas. Artikelnumret i kassan är nyckeln: finns det redan uppdateras vinet, annars skapas det. Tomma celler ändrar ingenting, viner som saknas i filen lämnas orörda och "Antal flaskor" läggs till som inleverans. Allt sparas i en transaktion, högst 500 rader per import.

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
| `record_delivery` | personal | leverans med flera viner i en transaktion |
| `submit_inventory_count` | personal | månadsinventering med värderad avvikelse |
| `anonymize_old_bookings` | pg_cron | GDPR-gallring varje natt |

Roller: gäst (ingen inloggning), `staff` och `admin` (tabellen `staff_profiles`). Bara admin ser inköpspriser och marginaler.

## Kom igång lokalt

Kräver Docker och Node 20+.

```bash
npm install
npx supabase start             # lokal Supabase, kör migrationerna och seed.sql
cp .env.example .env.local     # fyll i URL och ANON_KEY som `supabase start` skriver ut
npm run dev                    # http://localhost:3000/menu
```

Seed-datan skapar två testkonton, **bara lokalt**: `admin@vinbar.test` / `admin-lokal-123` (ägare) och `personal@vinbar.test` / `personal-lokal-123` (personal).

Tester:

```bash
npm test                       # enhetstester (Vitest)
scripts/test-db.sh             # databastester (pgTAP), egen Docker-container
npx supabase db reset && npm run test:e2e   # webbläsartester mot nyss återställd lokal Supabase
```

Om Playwright inte hittar sin webbläsare: `npx playwright install chromium`, eller sätt `PW_CHROMIUM_PATH` till en befintlig Chromium.

Generera TypeScript-typer efter en ny migration: `npx supabase gen types typescript --local > lib/types/database.ts`

Personal och ägare läggs till i produktion så här: skapa användaren i Supabase Studio (Authentication → Add user) och lägg till en rad i `staff_profiles` med `role` = `staff` eller `admin`. Se `docs/drift.md`.

## Driftsätta

1. Skapa ett Supabase-projekt i en EU-region (Stockholm om möjligt) och kör `npx supabase link` och `npx supabase db push`.
2. Aktivera pg_cron om gallringsjobbet inte skapades (se `docs/drift.md`).
3. Koppla repot till Vercel och lägg in miljövariablerna från `.env.example`.
4. Sätt upp backupen enligt `docs/drift.md`.
