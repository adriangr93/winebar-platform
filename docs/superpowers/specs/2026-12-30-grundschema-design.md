# Design: Grundschema och struktur för winebar-platform

Datum: 2026-12-30 · Status: utkast för godkännande · Beställare: Adrian

## 1. Syfte och varför

En kvällsöppen vinbar på Kyrkogatan 25 i Göteborg: 33 platser inne, 20 ute under säsong, öppet tisdag till lördag, 60–80 vintitlar som byts ofta. Plattformen ska ge gästerna en smidig digital vinlista och bokning, och ge ägaren kontroll över lager och marginaler, utan dyra licenser.

Den här första leveransen lägger grunden: databasen (en Supabase-migration) och en mappstruktur för Next.js. Inget gränssnitt och ingen CRUD byggs nu. Adrian vill bli tillfrågad innan nästa steg.

## 2. Mål, icke-mål och anti-mål

**Mål för plattformen som helhet**
- QR-vinlista (`/menu`) med filter på stil, druva, land, pris och glas. Slutsålda viner döljs eller markeras automatiskt.
- Bordsbokning med väntelista (`/book`), automatisk bekräftelse och avbokningslänk via e-post (Resend).
- Lager och inventering (`/admin/inventory`): samma vin säljs som flaska (75 cl) eller glas (15 cl, eventuellt provglas 7,5 cl). Månatlig inventering, svinn och inköp.
- Försäljning i kassan räknar automatiskt ner lagret via `/api/webhooks/pos`.
- Marginalöversikt (`/admin/dashboard`): teoretisk bruttomarginal (mål 73 % TG), bästsäljare, lågt saldo och svinn.

**Mål för den här leveransen**
1. `supabase/migrations/0001_initial_schema.sql`: enums, tabeller, index, `updated_at`-triggers, RLS-policies och RPC-funktioner, däribland den atomära glasförsäljningen.
2. En dokumenterad mappstruktur för Next.js App Router.
3. Repot `winebar-platform` på GitHub (privat), med den här designen, migrationen, mappstrukturen och en README.

**Icke-mål**
- Kassasystem, kortinlösen, bokföring och lön, inventarieregister och personalliggare. Allt det köps in.
- UI-komponenter och CRUD-sidor i den här leveransen.
- Att para ihop bord för stora sällskap, och att flytta gäster från väntelistan automatiskt (se 6.4).

**Anti-mål (misslyckanden även om allt tekniskt fungerar)**
- Plattformen stoppar eller saktar ner försäljningen. Kassan måste fungera även om plattformen, Supabase eller internet ligger nere.
- Personalen behöver dubbelregistrera försäljning under service.
- Ett lagerfel eller en synkstörning låser systemet så att man inte kan justera saldot eller lägga in en bokning manuellt.
- Barpersonalen ser inköpspriser eller marginaler.
- Gästdata sparas längre än den behövs.
- Systemet blir beroende av en persons minne.

## 3. Begränsningar

- Stack (Adrians val): Next.js App Router med TypeScript, Tailwind, shadcn/ui, Supabase (Postgres, Auth, RLS, Realtime), Resend och Vercel.
- Få rörliga delar. Adrian är IT-konsult dagtid och ska kunna sköta systemet på kvällar. Inga extra tjänster utöver stacken plus GitHub Actions för backup.
- Personalens vyer ska fungera på mobil och iPad (påverkar senare UI, inte schemat).
- Kassasystem är inte valt. Webhooken måste därför vara en tunn, utbytbar adapter.
- GDPR: bara nödvändig gästdata, automatisk gallring och en integritetspolicy på `/book`.

## 4. Angreppssätt

| | Logik i databasen (valt) | Logik i Next.js |
|---|---|---|
| Hur | Bokning, lagerdragning, inventering och gallring är SQL-funktioner (RPC) med spärrar i databasen. Next.js anropar dem. | Server actions med service-nyckel har logiken. Databasen har tabeller och RLS. |
| För | Få rörliga delar. Fungerar oavsett anropare (appen, webhooken, Supabase Studio vid manuell reserv). Dubbelbokning och dubbelräknad försäljning stoppas i databasen. | Enklare att enhetstesta i TypeScript. |
| Emot | Mer SQL. Tester skrivs i SQL (pgTAP) eller som integrationstester. | Skyddet finns bara i appen. Den manuella reservvägen kringgår det. |

**Adrian valde logik i databasen (2026-12-30).**

## 5. Beslut som tagits i samtalet

- Vissa bord hålls utanför onlinebokningen för drop-in, med en flagga per bord.
- Systemet väljer bord direkt vid bokning och bekräftar automatiskt. Personalen kan flytta gästen i admin. Om inget bord passar hamnar gästen på väntelistan.
- Inköpspris ligger i en egen tabell som bara admin kan läsa, eftersom RLS spärrar rader och inte kolumner.
- Webhooken verifieras med HMAC-signatur och är idempotent med kassans händelse-ID.
- Gallringen körs nattligt med `pg_cron` i Supabase.
- Backup: Supabases egna dagliga backuper plus ett nattligt `pg_dump` via GitHub Actions till ett ställe som Adrian äger.
- Dokumentation på svenska i repot: README och en driftmanual.

## 6. Datamodell

Alla tabeller ligger i schemat `public` och har `id uuid default gen_random_uuid()`. Tabeller som ändras har `created_at` och `updated_at timestamptz`, och en gemensam trigger `set_updated_at()` sätter `updated_at`.

### 6.1 Enums
- `wine_style`: red, white, sparkling, orange, rose, sweet, non_alcoholic
- `movement_type`: pos_sale_bottle, pos_sale_glass, pos_refund, restock, spoilage, staff_tasting, manual_adjustment (`pos_refund` är tillagd: makulering/retur i kassan lägger tillbaka lagret, se 7.2. *Mitt val.*)
- `table_zone`: indoor, outdoor
- `booking_status`: confirmed, waitlist, seated, cancelled, no_show
- `app_role`: admin, staff

### 6.2 Roller och inställningar
- **`staff_profiles`**: `user_id` (PK, FK till `auth.users`, on delete cascade), `display_name`, `role app_role`, `is_active bool`. Hjälpfunktioner `is_staff()` (staff eller admin, aktiv) och `is_admin()`. De är `security definer` och `stable`, så att RLS inte loopar.
- **`venue_settings`** (en rad, `id = 1` med check): `sitting_minutes` (120), `opening_time` (16:00), `last_booking_time` (21:30), `closing_time` (23:00), `open_weekdays int[]` ({2,3,4,5,6}, ISO: tis–lör), `outdoor_season_start` och `outdoor_season_end` (date, nullable), `max_party_size` (8), `booking_retention_days` (90), `low_stock_threshold_bottles` (3), `target_margin` (0.73), `vat_rate` (0.25). Admin redigerar. Alla värden i parentes är startvärden (mitt val) och ska bekräftas.

### 6.3 Viner och lager
- **`wines`**: enligt Adrians spec (`pos_sku` unik, `name`, `producer`, `vintage int` nullable för NV, `country`, `region`, `grapes text[]`, `style`, `tasting_notes`, `food_pairings`, `bottle_price_inc_vat`, `glass_price_inc_vat` nullable, `stock_bottles_sealed int`, `stock_open_cl numeric(6,1)`, `is_active`, `is_by_the_glass`). Ändringar mot specen:
  - `purchase_price_ex_vat` flyttas till `wine_costs`.
  - Ny kolumn `bottle_size_cl numeric(5,1) default 75`, eftersom söta viner ofta säljs i 37,5 eller 50 cl och magnum förekommer. *Mitt val.*
  - Genererad kolumn `is_sold_out = stock_bottles_sealed <= 0 and stock_open_cl < 15` (stored), enligt specens regel.
  - Check: `glass_price_inc_vat` krävs när `is_by_the_glass`. Priser ≥ 0.
  - Index: `(is_active, style)`, GIN på `grapes`, unik `pos_sku`.
- **`wine_costs`**: `wine_id` (PK, FK), `purchase_price_ex_vat numeric(10,2)`, `updated_at`. Bara admin.
- **`inventory_movements`**: `id`, `wine_id` (FK, not null), `created_at`, `movement_type` (not null), `quantity_cl numeric(8,1) not null`, `note text`, plus `quantity_cl` med tecken (negativt = ut ur lagret, positivt = in), `bottles_opened int default 0` (hur många förseglade flaskor rörelsen öppnade), `external_ref text unique` nullable (kassans händelse-ID), `created_by uuid` nullable, `unit_price_inc_vat numeric` nullable (vad som togs betalt, för bästsäljare och intäkt). Rader ändras och tas aldrig bort, så att historiken bevaras. Rättelser görs med `manual_adjustment`. Index: `(wine_id, created_at desc)`, `(movement_type, created_at)`.
- **`inventory_counts`**: `id`, `count_date date`, `wine_id` (FK), `expected_bottles int`, `counted_bottles int`, `expected_open_cl numeric(6,1)`, `counted_open_cl numeric(6,1)`, `variance_value_ex_vat numeric(10,2)`, plus `counted_by`, `created_at`, och unik `(count_date, wine_id)`. `expected_*` och `variance_value_ex_vat` fylls av RPC:n, inte av klienten.

### 6.4 Bord och bokningar
- **`tables`**: `name`, `capacity int > 0`, `zone`, `is_active bool`, `bookable_online bool default true`, `sort_order int`. `create_booking` väljer bara bord med `bookable_online`. Övriga bord är för drop-in och nås via `staff_create_booking`. Admin ändrar flaggan. (Adrians beslut 2026-12-30.)
- **`bookings`**: `id`, `booking_date date`, `start_time time`, `end_time time`, `party_size int`, `table_id` (FK, nullable vid väntelista), `guest_name text not null`, `guest_email text` (nullable efter anonymisering, och för walk-ins), `guest_phone text`, `notes text`, `status booking_status default 'confirmed'`, plus:
  - `cancel_token uuid default gen_random_uuid() unique`, för avbokningslänken.
  - `created_at`, `updated_at`, `anonymized_at timestamptz`.
  - `preferred_zone table_zone` nullable.
  - `email_consent`-fält behövs inte. Bekräftelsemejlet är en del av tjänsten.
  - Check: `end_time > start_time`, `party_size between 1 and 20`.
  - **Dubbelbokningsspärr:** `btree_gist` och en exclusion constraint på `(table_id with =, tsrange(booking_date + start_time, booking_date + end_time) with &&)` där `status in ('confirmed','seated')`.
  - Index: `(booking_date, status)`, `(guest_email)`.
- Väntelistan flyttas inte automatiskt. När en bokning avbokas syns det för personalen via Realtime, och de kontaktar gästen. *Mitt val, för att hålla MVP:n enkel.*
- Sällskap större än `max_party_size` eller största bordet får ett felmeddelande om att ringa. Bord paras inte ihop. *Mitt val.*

## 7. Funktioner (RPC)

Alla funktioner som skriver är `security definer` med `set search_path = public`, och gör sin egen behörighetskontroll. Lagerfunktioner låser vinraden med `select … for update`, så att två samtidiga försäljningar inte krockar.

### 7.1 `record_glass_sale(p_wine_id uuid, p_quantity_cl numeric default 15, p_external_ref text default null, p_unit_price numeric default null)`
1. Om `p_external_ref` redan finns i `inventory_movements`: returnera den befintliga raden och gör ingenting mer (idempotens).
2. Lås vinraden.
3. Så länge `stock_open_cl < p_quantity_cl` och `stock_bottles_sealed > 0`: dra en förseglad flaska och lägg `bottle_size_cl` på `stock_open_cl`. Räkna `bottles_opened`.
4. Dra `p_quantity_cl` från `stock_open_cl`.
5. Skapa en rörelse `pos_sale_glass` med `quantity_cl = -p_quantity_cl`.
6. Returnera nytt saldo och `is_sold_out`.

**Om lagret inte räcker**, alltså om försäljningen redan skett i kassan men saldot säger att vinet är slut, **avbryts inget.** Försäljningen registreras och `stock_open_cl` får bli negativt. Det syns som en avvikelse i översikten och rättas vid inventering. Därför har `stock_open_cl` ingen check `>= 0`, men `stock_bottles_sealed` har det. *Mitt val. Motivering: kassan är sanningen, och plattformen får aldrig vägra en försäljning som redan har skett.*

Får anropas av: `is_staff()` och servicerollen (webhooken).

### 7.2 Övriga lagerfunktioner
- `record_bottle_sale(p_wine_id, p_quantity int default 1, p_external_ref, p_unit_price)`: drar förseglade flaskor. Om det saknas förseglade flaskor tas resten från `stock_open_cl` som cl, och annars gäller samma princip som ovan (inget avbryts).
- `record_pos_refund(p_original_external_ref, p_external_ref)`: lägger tillbaka mängden från den ursprungliga försäljningen som `pos_refund` (positiv `quantity_cl`, till `stock_open_cl` för glas och till `stock_bottles_sealed` för flaska). Idempotent på `p_external_ref`. Om originalet saknas loggas händelsen i `pos_unmatched_events`. *Mitt val.*
- `record_stock_movement(p_wine_id, p_type, p_bottles int, p_cl numeric, p_note)`: för `restock`, `spoilage`, `staff_tasting` och `manual_adjustment`. Staff och admin.
- `submit_inventory_count(p_count_date date, p_rows jsonb)`: tar en lista med `{wine_id, counted_bottles, counted_open_cl}`. Den räknar fram förväntat saldo från nuvarande saldo, och värdet på avvikelsen med `wine_costs`. Sedan skriver den `inventory_counts`, sätter saldot till det räknade och skapar en `manual_adjustment`-rörelse per vin med avvikelse. Allt sker i en transaktion. Staff och admin. Personalen ser inte avvikelsevärdet i kronor eftersom det kommer från kostnadstabellen.

### 7.3 Bokning
- `create_booking(p_date, p_start_time, p_party_size, p_guest_name, p_guest_email, p_guest_phone, p_notes, p_preferred_zone)`: kan anropas av `anon`.
  - Validerar mot `venue_settings`: öppen veckodag, tid mellan öppning och sista bokning, datum inte bakåt i tiden och högst 60 dagar fram, uteservering bara under säsong, och gästantal inom gränsen.
  - `end_time = start_time + sitting_minutes`.
  - Väljer det minsta aktiva bordet med `capacity >= party_size`, med önskad zon först och annars inomhus, som inte krockar. Om ett bord hittas blir status `confirmed`, annars `waitlist` med `table_id null`.
  - Returnerar `id`, `status`, `cancel_token`, `start_time` och `end_time`. Next.js skickar mejlet med Resend.
- `get_booking_by_token(p_token)` och `cancel_booking_by_token(p_token)`: `anon`. Returnerar bara datum, tid, antal och status. Avbokning är tillåten fram till starttiden.
- `staff_create_booking(...)`, för staff och admin: samma fält plus valfritt `p_table_id` och `p_status` (t.ex. `seated` för walk-in). Den hoppar över reglerna för veckodag, tidsfönster, säsong och gästantal, men respekterar dubbelbokningsspärren. Den används för telefonbokningar, stora sällskap och walk-ins, och är den manuella reservvägen i personalens gränssnitt. *Mitt val.*
- Gäster läser aldrig tabellen `bookings` direkt.
- Spam och missbruk (honeypot eller Cloudflare Turnstile, begränsning per IP) hanteras i Next.js. *Lämnas till byggaren.*

### 7.4 GDPR
- `anonymize_old_bookings()`: för bokningar där `booking_date < current_date - booking_retention_days` och `anonymized_at is null` sätts namn till 'Anonymiserad', e-post och telefon till null, anteckningar till null och `anonymized_at` till now(). Statistik över antal och tider finns kvar.
- Schemaläggs med `pg_cron` varje natt kl. 04:00. `cron.schedule` ligger i migrationen, inslaget i ett villkor som kontrollerar om tillägget finns.

### 7.5 Vyer för översikten (bara admin)
- `v_wine_margins`: per vin, flaskpris och glaspris exkl. moms, inköpspris, TG för flaska och glas (glas = inköp × glas_cl / flask_cl).
- `v_sales_last_30d`: sålda cl, flaskor och glas samt intäkt per vin från `inventory_movements`.
- `v_low_stock` och `v_spoilage_30d`.
- Vyerna skapas med `security_invoker = true`, så att RLS på underliggande tabeller gäller. Admin-skyddet kommer från att `wine_costs` bara kan läsas av admin.

## 8. Behörighet (RLS)

RLS är på i alla tabeller. Inga policies finns för `anon` utom de som anges nedan.

| Tabell | anon (gäst) | staff | admin |
|---|---|---|---|
| wines | läsa där `is_active` | läsa allt, uppdatera saldo bara via RPC | allt |
| wine_costs | – | – | allt |
| inventory_movements | – | läsa, skapa bara via RPC | läsa, skapa via RPC |
| inventory_counts | – | läsa, skapa via RPC | läsa |
| tables | läsa aktiva (namn, zon, kapacitet) | läsa | allt |
| bookings | – (bara via RPC) | läsa, uppdatera status och bord | allt |
| venue_settings | läsa | läsa | uppdatera |
| staff_profiles | – | läsa sin egen | allt |

Staff får inte redigera vininformation eller priser. Spec: staff "får se bokningar, ändra bordsstatus och göra inventering", och admin har "full tillgång till inköpspriser, marginaler och inställningar". Personal läggs till genom att admin skapar en användare i Supabase Auth och en rad i `staff_profiles`. Det beskrivs i driftmanualen.

## 9. Kassawebhooken

`app/api/webhooks/pos/route.ts`, Node runtime:
1. Läser rå body och verifierar HMAC-SHA256 mot `POS_WEBHOOK_SECRET` med tidskonstant jämförelse. Fel signatur ger 401.
2. En adapter (`lib/pos/adapter.ts`) översätter kassans format till `{external_ref, pos_sku, kind: 'bottle'|'glass'|'taster', quantity, unit_price}`. Den första adaptern skrivs när kassan är vald. Fram till dess finns ett generiskt JSON-format för test.
3. Slår upp vinet på `pos_sku` och anropar rätt RPC med servicerollen. Okänd SKU loggas i `pos_unmatched_events` (external_ref, payload, received_at) och svarar 200, så att kassan inte försöker igen i all oändlighet.
4. Svarar snabbt. Om plattformen ligger nere påverkas inte kassan.

## 10. Drift, backup och dokumentation

- `supabase/seed.sql`: bord (exempel som summerar till 33 inne och 20 ute), inställningar och några exempelviner.
- `.github/workflows/backup.yml`: nattlig `pg_dump` till en krypterad artefakt eller ett privat lagringsställe. Det exakta målet bestäms vid uppsättningen.
- `docs/drift.md` (svenska): när kassasynken strular, manuell lagerjustering, manuell bokning, lägga till personal, återställa backup.
- README: lokal start med Supabase CLI, miljövariabler och deploy till Vercel.

## 11. Mappstruktur (Next.js App Router)

```
winebar-platform/
├─ app/
│  ├─ (public)/                  # gästdelen, ingen inloggning
│  │  ├─ layout.tsx
│  │  ├─ menu/page.tsx           # QR-vinlista
│  │  ├─ book/
│  │  │  ├─ page.tsx             # bokningsformulär
│  │  │  ├─ actions.ts           # server action -> rpc create_booking + Resend
│  │  │  └─ cancel/[token]/page.tsx
│  │  └─ integritet/page.tsx     # integritetspolicy
│  ├─ (admin)/admin/
│  │  ├─ layout.tsx              # kräver inloggning och roll
│  │  ├─ page.tsx                # -> redirect till bookings
│  │  ├─ bookings/page.tsx       # dagens bokningar, bordsstatus (staff)
│  │  ├─ inventory/
│  │  │  ├─ page.tsx             # saldo, svinn, inköp (staff)
│  │  │  └─ count/page.tsx       # månadsinventering (staff)
│  │  ├─ wines/page.tsx          # vinregister och priser (admin)
│  │  ├─ dashboard/page.tsx      # marginalöversikt (admin)
│  │  └─ settings/page.tsx       # inställningar och personal (admin)
│  ├─ login/page.tsx
│  ├─ api/webhooks/pos/route.ts
│  └─ layout.tsx
├─ components/                   # ui/ (shadcn), menu/, booking/, admin/
├─ lib/
│  ├─ supabase/{client,server,admin}.ts   # webbläsare, server, servicerollen
│  ├─ pos/{verify,adapter}.ts
│  ├─ email/{resend,templates}.ts
│  └─ types/database.ts          # genereras med supabase gen types
├─ middleware.ts                 # skyddar /admin, förnyar session
├─ supabase/
│  ├─ migrations/0001_initial_schema.sql
│  ├─ seed.sql
│  └─ tests/                     # pgTAP-tester för RPC och RLS
├─ docs/
│  ├─ superpowers/specs/2026-12-30-grundschema-design.md
│  └─ drift.md
└─ .github/workflows/backup.yml
```

I den här leveransen skapas bara mappar och tomma platshållarfiler (eller en README per mapp) för app-delen. Inga komponenter skrivs.

## 12. Verifiering

- Migrationen körs rent mot en lokal Supabase (`supabase db reset`).
- pgTAP-tester för: glasförsäljning som öppnar ny flaska, provglas 7,5 cl, idempotens på `external_ref`, försäljning när lagret inte räcker, `is_sold_out`, dubbelbokningsspärren, att `create_booking` faller till väntelistan, att anon inte kan läsa `bookings` eller `wine_costs`, att staff inte kan läsa `wine_costs`, och anonymiseringen.

## 13. Lämnas till byggaren

- Exakta namn på index och constraints, kolumnprecision utöver det som anges, och felkoder och meddelanden i RPC:erna.
- Spamskydd på bokningsformuläret.
- Backupens lagringsmål (krypterad GitHub-artefakt eller Supabase Storage-bucket i annat projekt). Det nattliga `pg_dump` är huvudbackupen oavsett Supabase-plan, eftersom gratisplanen saknar dagliga backuper och kan pausas. En återställning ska provas och beskrivas i `docs/drift.md`. *Mitt val.*
- Supabase-projektet läggs i en EU-region (helst Stockholm) av GDPR-skäl. Repot ägs av Adrians GitHub-konto (adriangr93) och är privat. *Mitt val.*
- Hur seed-borden fördelas, så länge de summerar till 33 inne och 20 ute.
