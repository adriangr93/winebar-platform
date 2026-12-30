# Bordsbokning: design

Godkänd av Adrian 2026-12-30 ("Ja det låter bra"). Bygger på grundschemat (`create_booking`, `staff_create_booking`, avbokning via token, gallring) och grenen `vinlista` (Next.js-grund, inloggning, tema).

## Syfte
Gäster bokar bord själva utan att ringa, och personalen har kvällens bokningar på en iPad. Ingen bokning får gå förlorad för att mejl eller nät strular, och personalen ska alltid kunna lägga in och ändra bokningar manuellt.

## Mål
- `/book`: gästen väljer datum, antal och inne/ute och ser **lediga tider** som knappar. En full tid erbjuder väntelista. Sedan namn, e-post, telefon och önskemål, med kort integritetstext och länk till `/integritet`.
- Bekräftelsesida och bekräftelsemejl med datum, tid, antal, status (bekräftad eller väntelista) och avbokningslänk `/book/cancel/<token>`.
- Avbokningssidan visar bokningen och har en knapp. Avbokning sker bara med knappen (POST), aldrig när länken öppnas, eftersom mejlprogram förhandsladdar länkar.
- `/admin/bookings` (personal och ägare): en kväll i taget. Bokningar i tidsordning med bord, namn, antal, telefon och önskemål. Åtgärder: Till bords, Uteblev, Avboka, Flytta bord. Väntelistan med "Ge bord". Snabbformulär för telefonbokning och walk-in. Bordsöversikt för kvällen. Uppdateras live (Realtime) och laddas om i bakgrunden en gång i minuten om Realtime inte når fram.
- Spamskydd: dolt fält (honeypot) och en minsta ifyllnadstid, utöver databasens gräns på två bokningar per e-post/telefon och dag.

## Inte med nu
- Automatisk flytt från väntelistan (personalen kontaktar gästen, enligt grundschemat).
- Sammanslagning av bord för stora sällskap (personalen bokar manuellt).
- Påminnelsemejl, SMS, ändring av bokning från gästens sida (gästen avbokar och bokar om).
- Inställningssida för öppettider (ändras i Supabase Studio tills `/admin/settings` byggs).

## Anti-mål
- Att en gäst tror att hen har bord men står på väntelistan. Status ska stå tydligt på sidan och i mejlet.
- Att ett mejlfel stoppar bokningen. Bokningen sparas först, mejlet är ett försök efteråt.
- Att personalen inte kan arbeta när Realtime eller mejl är nere.

## Tillvägagångssätt
1. **Visa lediga tider (valt).** En ny RPC räknar fram vilka tider som har ett ledigt bord. Gästen ser alternativen innan hen fyller i uppgifter.
2. Fri tid, sedan bekräftelse eller väntelista. Enklast, men gästen ser inte alternativ och kan hamna på väntelistan i onödan.
3. Kalender med alla dagar och tider på en gång. Mer att bygga och tyngre på mobil.

## Beslut
- **Ny RPC `available_slots(p_date, p_party_size, p_zone)`** (anon): returnerar `(start_time, available)` för var 30:e minut från öppning till sista bokning. Stängd dag, passerad tid eller för stort sällskap ger inga rader respektive ett tydligt fel. Avslöjar inget om andra gäster. Mitt val: steget 30 minuter som ny kolumn `venue_settings.slot_minutes` (standard 30).
- **`create_booking`** behålls. Om ett bord hinner tas mellan visning och bokning hamnar gästen på väntelistan, och bekräftelsesidan säger det. Fix från grundschemats lista: en krock med personalens bokning (exclusion_violation) leder till väntelista i stället för ett tekniskt fel.
- **Realtime:** `bookings` läggs till i publikationen `supabase_realtime`. RLS gör att bara personal får händelserna.
- **Mejl:** Resend via deras REST-API med `fetch` (inget extra paket). Utan `RESEND_API_KEY` skrivs mejlet till serverloggen. Avsändare `BOOKING_FROM_EMAIL`, länkar byggs från `NEXT_PUBLIC_SITE_URL`. Kräver att Adrian verifierar en domän i Resend.
- **Personalens ändringar** görs som vanliga uppdateringar under RLS (personal får redan uppdatera status och bord). En krock vid bordsbyte ger "Bordet är upptaget då".
- **Tider och datum** visas i `Europe/Stockholm` med svensk formatering. "I kväll" räknas i den tidszonen.
- `/admin` skickar personal till `/admin/bookings` och ägaren till vinregistret som förut (mitt val: ägaren når bokningar via menyn).

## Kvar till byggaren
Exakt layout, texter i mejlet, hur bordsöversikten ritas.
