# Grundschema för winebar-platform: byggplan

> **För agenter:** Använd superpowers:subagent-driven-development eller superpowers:executing-plans för att genomföra planen uppgift för uppgift. Stegen använder kryssrutor (`- [ ]`).

**Mål:** En körbar Supabase-migration (`0001_initial_schema.sql`) med schema, RLS och RPC, verifierad med pgTAP. Dessutom ett Next.js-skelett med tomma platshållare, dokumentation och ett privat GitHub-repo.

**Arkitektur:** All affärslogik ligger i Postgres som `security definer`-funktioner med spärrar i databasen (design §4). Next.js kommer senare att bara anropa RPC:er. Testerna körs mot imagen `supabase/postgres` i Docker, som har rollerna anon/authenticated/service_role, `auth.uid()`, pgtap, pg_cron och btree_gist.

**Stack:** PostgreSQL 15 (Supabase), pgTAP, Bash, Next.js App Router (bara mappar).

**Spec:** `docs/superpowers/specs/2026-12-30-grundschema-design.md`

## Globala krav
- En enda migrationsfil: `supabase/migrations/0001_initial_schema.sql`. Den ska kunna köras på en ny Supabase-databas utan fel.
- Alla skrivande RPC:er är `security definer` med `set search_path = public` och gör en egen behörighetskontroll.
- RLS är på i alla tabeller i `public`.
- Startvärden i `venue_settings`: sitting_minutes 120, opening_time 16:00, last_booking_time 21:30, closing_time 23:00, open_weekdays {2,3,4,5,6}, max_party_size 8, booking_retention_days 90, low_stock_threshold_bottles 3, target_margin 0.73, vat_rate 0.25.
- `is_sold_out = stock_bottles_sealed <= 0 and stock_open_cl < 15`.
- Inga UI-komponenter.

## Granskningsfokus
1. Två glasförsäljningar samtidigt på sista centilitern. Väntat: båda registreras och saldot stämmer (radlås). Testas med två sekventiella anrop och en kontroll av `for update` i funktionskällan.
2. En webhook som skickas två gånger med samma `external_ref`. Väntat: lagret dras en gång. Testas i uppgift 3.
3. En gäst bokar ett bord som bara är för drop-in (`bookable_online = false`). Väntat: det bordet väljs aldrig. Testas i uppgift 4.
4. En anonym användare försöker anropa `staff_create_booking`, `record_glass_sale` eller läsa `wine_costs`. Väntat: nekas. Testas i uppgift 5.
5. Bokning på en måndag eller efter 21:30. Väntat: avvisas med ett tydligt fel. Testas i uppgift 4.

---

### Uppgift 1: Repo, testverktyg och basschema

**Filer:** `supabase/migrations/0001_initial_schema.sql` (avsnitt 1–3), `scripts/test-db.sh`, `supabase/tests/01_schema.test.sql`, `.gitignore`

**Producerar:** Enums enligt design §6.1 (inklusive `pos_refund`). Tabellerna `staff_profiles`, `venue_settings` (rad id=1 infogas), `wines`, `wine_costs`, `inventory_movements`, `inventory_counts`, `tables`, `bookings`, `pos_unmatched_events`. Funktionerna `set_updated_at()`, `is_staff() returns boolean` och `is_admin() returns boolean`. Exclusion constraint `bookings_no_overlap`.

- [ ] Testa (pgTAP): tabellerna finns. `is_sold_out` är true för (0 flaskor, 10 cl) och false för (0, 15) och för (1, 0). Två överlappande `confirmed` på samma bord ger fel med 23P01, men `cancelled` + `confirmed` går bra. `glass_price_inc_vat` null med `is_by_the_glass` ger 23514. `updated_at` ändras vid update.
- [ ] `scripts/test-db.sh` startar containern `supabase/postgres:15.8.1.085` om den inte körs, återskapar databasen `test`, kör migrationen och sedan `pg_prove` (eller psql med pgTAP) på `supabase/tests/*.test.sql`. Skriptet avslutar med en felkod om något test fallerar.
- [ ] Kör och se att testerna misslyckas. Skriv migrationsavsnitten. Kör och se att de går igenom. Committa.

### Uppgift 2: Lager-RPC:er

**Filer:** migrationen (avsnitt 4), `supabase/tests/02_inventory.test.sql`

**Producerar:**
- `record_glass_sale(p_wine_id uuid, p_quantity_cl numeric default 15, p_external_ref text default null, p_unit_price numeric default null) returns jsonb` `{movement_id, stock_bottles_sealed, stock_open_cl, is_sold_out, duplicate}`
- `record_bottle_sale(p_wine_id uuid, p_quantity int default 1, p_external_ref text default null, p_unit_price numeric default null) returns jsonb` (samma form)
- `record_pos_refund(p_original_external_ref text, p_external_ref text) returns jsonb`
- `record_stock_movement(p_wine_id uuid, p_type movement_type, p_bottles int default 0, p_cl numeric default 0, p_note text default null) returns jsonb`
- `submit_inventory_count(p_count_date date, p_rows jsonb) returns int` (antal rader)

- [ ] Testa: (2 flaskor, 10 cl) + glas 15 ger (1, 70) och `bottles_opened` 1. Provglas 7,5 ur (0, 10) ger (0, 2.5) och sold out. Samma `external_ref` två gånger dras en gång och `duplicate` blir true. Glas ur (0, 5) ger (0, -10) utan fel. Flaskförsäljning ur (0, 75) ger (0, 0). Retur av en glasförsäljning återställer 15 cl. Restock 6 ger +6 flaskor. Inventering (räknat 4, 30 cl mot förväntat 5, 10 cl) ger varians = (−75 + 20) / 75 × inköpspris och sätter saldot till 4/30. Funktionskällan innehåller `for update`.
- [ ] Behörighet i varje funktion: `is_staff()` eller `auth.role() = 'service_role'`, annars `raise exception ... using errcode = '42501'`.
- [ ] Rött, implementera, grönt, committa.

### Uppgift 3 ingår i uppgift 2 (idempotens). Inget separat arbete.

### Uppgift 4: Boknings-RPC:er

**Filer:** migrationen (avsnitt 5), `supabase/tests/03_booking.test.sql`

**Producerar:**
- `create_booking(p_date date, p_start_time time, p_party_size int, p_guest_name text, p_guest_email text, p_guest_phone text, p_notes text default null, p_preferred_zone table_zone default null) returns jsonb` `{id, status, cancel_token, table_name, start_time, end_time}`. Får anropas av anon.
- `staff_create_booking(p_date, p_start_time, p_party_size, p_guest_name, p_guest_email default null, p_guest_phone default null, p_notes default null, p_table_id uuid default null, p_status booking_status default 'confirmed') returns jsonb`
- `get_booking_by_token(p_token uuid) returns jsonb` `{booking_date, start_time, party_size, status}`
- `cancel_booking_by_token(p_token uuid) returns boolean`

- [ ] Testa (bord: A2 med 2 platser inne, B4 med 4 inne, D2 med 2 inne men `bookable_online=false`, U4 med 4 ute; datum = nästa tisdag): 2 personer får A2. 2 personer till får B4 (inte D2). En tredje får väntelista (U4 är ute och inte säsong). Med säsong satt och önskad zon ute blir det U4. En måndag, tiden 22:00 och 9 personer ger fel med errcode 22023. `staff_create_booking` med `p_table_id` = D2 fungerar. Avbokning via token sätter `cancelled`, och därefter kan A2 bokas igen. Avbokning efter starttiden returnerar false.
- [ ] Bordsval: `order by (zone = coalesce(p_preferred_zone,'indoor')) desc, capacity, sort_order`, med `not exists` mot överlappande bokningar och ett fångat 23P01 för krock. Lås `pg_advisory_xact_lock(hashtext(p_date::text))` för att serialisera bokningar per dag.
- [ ] Rött, implementera, grönt, committa.

### Uppgift 5: RLS, vyer och GDPR

**Filer:** migrationen (avsnitt 6–8), `supabase/tests/04_rls.test.sql`

**Producerar:** Policies enligt design §8. `grant execute` enligt tabellen nedan, med `revoke execute ... from public` först. Vyerna `v_wine_margins`, `v_sales_last_30d`, `v_low_stock` och `v_spoilage_30d` (`security_invoker`). `anonymize_old_bookings() returns int`. pg_cron-jobbet `anonymize-old-bookings` kl. `0 4 * * *` (bara om tillägget finns).

| Funktion | anon | authenticated | service_role |
|---|---|---|---|
| create_booking, get/cancel_booking_by_token | ja | ja | ja |
| övriga RPC:er | – | ja (kontroll i funktionen) | ja |
| anonymize_old_bookings | – | – | ja |

- [ ] Testa med `set local role anon` / `authenticated` och `request.jwt.claims`: anon ser bara aktiva viner, 0 rader i `bookings` och `wine_costs`, och får 42501 på `record_glass_sale`. Staff ser bokningar, kan uppdatera `status`, ser 0 rader i `wine_costs` och `v_wine_margins`, och kan inte uppdatera `wines.bottle_price_inc_vat`. Admin ser allt. En inaktiverad staff-användare behandlas som anon. `anonymize_old_bookings()` tar bort persondata ur en bokning som är 91 dagar gammal men lämnar en som är 89 dagar.
- [ ] Rött, implementera, grönt, committa.

### Uppgift 6: Seed, skelett, dokumentation och backup

**Filer:** `supabase/seed.sql`, `supabase/config.toml` (minimal), mappträdet enligt design §11 med en `README.md` eller tom `.gitkeep` per route-mapp, `README.md`, `docs/drift.md`, `.github/workflows/backup.yml`, `.env.example`

- [ ] Seed: bord som summerar till 33 inne och 20 ute (minst två med `bookable_online=false`) och 5 exempelviner med kostnader. Verifiera: `scripts/test-db.sh --seed` kör seeden utan fel, och `select sum(capacity)` per zon ger 33 och 20.
- [ ] backup.yml: nattligt cron `0 3 * * *`. `pg_dump` från `SUPABASE_DB_URL`, krypteras med `age` till `BACKUP_AGE_RECIPIENT` och laddas upp som en artefakt med 30 dagars lagring.
- [ ] drift.md på svenska: lägga till personal, manuell lagerjustering, manuell bokning, när kassasynken strular, återställa backup. Committa.

### Uppgift 7: GitHub

- [ ] Skapa ett privat repo `winebar-platform` under adriangr93, lägg till remote, pusha `main`.
