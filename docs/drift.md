# Driftmanual

Den här manualen är till för den som sköter plattformen, så att ingenting hänger på en persons minne.
Grundregeln: **kassan har alltid rätt och får aldrig stanna.** Om plattformen ligger nere fortsätter baren sälja i kassan som vanligt. Lagret rättas i efterhand.

## Lägga till personal

1. Supabase > Authentication > Users > *Add user*. Ange e-post och skicka en inbjudan.
2. Kopiera användarens UUID och kör i SQL Editor:
   ```sql
   insert into staff_profiles (user_id, display_name, role)
   values ('<uuid>', 'Förnamn', 'staff');   -- 'admin' för ägare
   ```
3. När någon slutar: `update staff_profiles set is_active = false where user_id = '<uuid>';`
   Det stänger all åtkomst direkt, även om personen fortfarande är inloggad.

Personal (`staff`) ser bokningar, ändrar bordsstatus, registrerar svinn och inleveranser och gör inventering. Den ser aldrig inköpspriser, marginaler eller inventeringens kronvärden. Bara `admin` gör det.

## När kassasynken strular

Försäljningen kommer in via `/api/webhooks/pos`. Om den har legat nere:

1. Kolla `pos_unmatched_events` (okända artikelnummer och returer utan original). Rätta `pos_sku` på vinet om det är fel.
2. Om kassan kan skicka om händelser: gör det. Samma `external_ref` räknas bara en gång, så det är ofarligt att skicka för många.
3. Annars: ta fram försäljningsrapporten per artikel från kassan och registrera i SQL Editor:
   ```sql
   select record_glass_sale('<wine_id>', 15);        -- ett glas
   select record_glass_sale('<wine_id>', 7.5);       -- provglas
   select record_bottle_sale('<wine_id>', 2);        -- två flaskor
   ```
   Eller nöj dig med att räkna lagret vid nästa inventering.

## Justera lager manuellt

I vanliga fall: `/admin/inventory` → knapparna Inleverans, Svinn, Provning och Justera på vinet. En leverans med flera viner läggs in på `/admin/inventory/inleverans`. Om sidan inte fungerar, skriv upp det på papper och lägg in det i Supabase Studio (SQL Editor) när det går:

```sql
select record_stock_movement('<wine_id>', 'restock', 12, 0, 'Leverans fakt 1234');   -- in 12 flaskor
select record_stock_movement('<wine_id>', 'spoilage', 0, 40, 'Oxiderad');           -- svinn 40 cl
select record_stock_movement('<wine_id>', 'staff_tasting', 0, 15, 'Genomgång');     -- personalprovning
select record_stock_movement('<wine_id>', 'manual_adjustment', -1, 0, 'Trasig flaska');
```

Ändra aldrig `stock_bottles_sealed` eller `stock_open_cl` direkt med `update`. Då saknas en rad i `inventory_movements`, och historiken stämmer inte.

Ett negativt `stock_open_cl` betyder att kassan sålt mer än plattformen trodde fanns. Det rättas vid inventering.

## Månadsinventering

`/admin/inventory/count`. Räkna förseglade flaskor och uppskatta öppnade med knapparna ¼, ½, ¾ (plus cl vid behov). Det som fylls i sparas i webbläsaren på just den enheten tills man trycker "Skicka", så en låst iPad eller tappat nät gör inget, men byt inte enhet mitt i. Bara ifyllda viner skickas, så inventeringen kan göras i omgångar samma dag. Räknas samma vin igen samma dag skrivs den förra räkningen över. Ägaren ser avvikelsen i kronor längst ner på sidan.

## Lägga in en bokning manuellt

I vanliga fall: `/admin/bookings` → "Ny bokning eller walk-in". Om sidan inte fungerar, skriv bokningen på papperslistan och lägg in den i Supabase Studio (SQL Editor) när det går. Personalens funktion följer inte reglerna för öppettider och gästantal, men kan aldrig dubbelboka ett bord:

```sql
select staff_create_booking('2027-03-12', '19:00', 6, 'Svensson', null, '0701234567', 'Ringde in');
select staff_create_booking(current_date, '20:15', 2, 'Walk-in', p_status => 'seated',
                            p_table_id => (select id from tables where name = 'Bar'));
```

## Väntelistan

Väntelistan flyttas inte upp automatiskt. När någon avbokar syns det i `/admin/bookings`. Ring eller mejla nästa gäst och flytta bokningen till ett bord (`update bookings set table_id = ..., status = 'confirmed'`).

## Bekräftelsemejl

Mejlen skickas med Resend. Kräver `RESEND_API_KEY` och `BOOKING_FROM_EMAIL` i Vercel, och att avsändardomänen är verifierad i Resend (DNS-poster hos domänleverantören). Utan nyckel sparas bokningen ändå och mejlet skrivs bara till loggen i Vercel. Ett mejlfel stoppar aldrig en bokning. `NEXT_PUBLIC_SITE_URL` måste vara den riktiga adressen, annars pekar avbokningslänken fel.

## Öppettider och sittningstid

Ändras i Supabase Studio → Table Editor → `venue_settings` (en rad): `opening_time`, `last_booking_time`, `closing_time`, `sitting_minutes`, `slot_minutes` (steg mellan tider på /book), `open_weekdays` (1 = måndag … 7 = söndag), `max_party_size`, `outdoor_season_start/end`. Ändringen syns direkt på /book.

## GDPR-gallring

`anonymize_old_bookings()` körs varje natt kl. 04:00 UTC av pg_cron och tar bort namn, e-post, telefon och anteckningar från bokningar som är äldre än `venue_settings.booking_retention_days` (90 dagar).

- Kontrollera att jobbet finns: `select * from cron.job;`
- Om migrationen inte kunde schemalägga det (pg_cron var avstängt): aktivera pg_cron under Database > Extensions och kör
  `select cron.schedule('anonymize-old-bookings', '0 4 * * *', 'select public.anonymize_old_bookings()');`
- Kör manuellt: `select anonymize_old_bookings();`

## Backup

Det finns två lager:

1. **Supabases egna dagliga backuper** (bara på betalplan). De återställs under Database > Backups.
2. **Nattlig `pg_dump` via GitHub Actions** (`.github/workflows/backup.yml`), krypterad med age och sparad som artefakt i 30 dagar. Det är huvudbackupen.

Första gången:
- Skapa en age-nyckel: `age-keygen -o winebar-backup.key`. Förvara filen offline, t.ex. i lösenordshanteraren.
- Lägg till repository secrets `SUPABASE_DB_URL` och `BACKUP_AGE_RECIPIENT` (den publika nyckeln `age1…`).
- Kör workflowet manuellt en gång (Actions > Databasbackup > Run workflow).

### Återställa

```bash
# Ladda ner artefakten från GitHub Actions och packa upp
age -d -i winebar-backup.key -o db.dump winebar-2027-01-15.dump.age
pg_restore --list db.dump | head                         # kontrollera innehållet
pg_restore --clean --if-exists --no-owner -d "$TARGET_DB_URL" db.dump
```

Prova återställningen mot ett tomt testprojekt minst en gång per halvår.

## Testa databasen lokalt

```bash
scripts/test-db.sh            # kör migrationen och alla pgTAP-tester i Docker
scripts/test-db.sh --seed     # med exempeldata
```

## Testförsäljning för marginalöversikten (bara lokalt)

Innan kassan är kopplad finns ingen försäljning. För att se `/admin/dashboard` fylld lokalt:

```bash
npx supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f scripts/demo-sales.sql
```

Skriptet skapar cirka 12 veckors påhittad försäljning, svinn, provning och en inventering, märkt `DEMO`.
Kör det aldrig mot produktionsdatabasen.
