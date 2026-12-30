# Design: Del 1 – vinlista (/menu) och vinregister (/admin/wines)

Datum: 2026-12-30 · Status: utkast för godkännande · Beställare: Adrian
Bygger på: `2026-12-30-grundschema-design.md` (gren `grundschema`)

## 1. Syfte

Det första gästerna och personalen möter. Gästen skannar en QR-kod vid bordet och hittar snabbt ett vin. Adrian lägger in och byter 60–80 viner utan mycket knappande. Delen lägger också Next.js-grunden (inloggning, Supabase-klienter, layout, design) som bokning, lager och översikt bygger vidare på.

## 2. Mål, icke-mål, anti-mål

**Mål**
- `/menu`: lista grupperad per stil, filterknappar för stil och "bara på glas", varje vin med glas- och flaskpris, smaknotis och staplar för fyllighet, sötma och syra. Slutsålda viner visas nedtonade med "Slut för i kväll". En frivillig guide "Hjälp mig välja" med tre frågor ger tre förslag bland viner på glas.
- `/admin/wines` (bara admin): lista, sök, skapa, redigera, inaktivera viner, inklusive inköpspris och smakprofil. Import från Excel (.xlsx) eller CSV med förhandsvisning innan något sparas.
- `/login`: inloggning för personal och admin. `/admin` skyddas.
- Next.js-grunden som senare delar återanvänder.

**Icke-mål (senare delar)**
- Bokning, lager och inventering, översikten, kassawebhooken.
- Bilder på flaskor. Flerspråkig meny (bara svenska nu).

**Anti-mål**
- `/menu` är en tom vit sida medan JavaScript laddar, eller känns seg på 4G vid bordet.
- En import skriver över eller skapar viner utan att Adrian har sett vad som händer.
- Personal (staff) ser inköpspriser.

## 3. Begränsningar

- Stack enligt grundschemat: Next.js App Router och TypeScript, Tailwind, shadcn/ui, Supabase, Vercel. Aktuella versioner 2026-12-30: next 16.5, react 19.3, @supabase/ssr 0.12, supabase-js 2.121, tailwindcss 4.3, zod 4.6.
- Next.js 16 kallar den gamla `middleware.ts` för `proxy.ts`. Sessionsförnyelse och skydd av `/admin` ligger där.
- Få rörliga delar: inga nya tjänster utöver det som finns.
- Utseende enligt godkända skisser: https://claude.ai/artifact/Y4ZaWapzVUHtuvkbqdAjU1 (mörk bakgrund #17131A, text #F3EDE6, accent #E8B07A, rubriker i Fraunces, brödtext i Inter, kort #211A26, touchytor minst 44 px).

## 4. Angreppssätt

| | Serverrenderat + server actions (valt) | Allt i webbläsaren | Supabase Studio som register |
|---|---|---|---|
| Hur | `/menu` renderas på servern, filter och guide i klienten. Admin sparar via server actions med zod-validering. | Sidorna anropar Supabase direkt, RLS skyddar. | Inget eget admin. |
| För | Snabb första visning, validering och fel på ett ställe. | Minst kod. | Snabbast att bygga. |
| Emot | Lite mer serverkod. | Tom sida tills JS laddat, validering dubblas. | Ingen import, ovänligt, personal får hela databasen. |

**Adrian valde serverrenderat med server actions (2026-12-30).**

## 5. Beslut i samtalet

- Lista plus smakprofil, och guiden som ett frivilligt val (Adrian).
- Slutsålda viner visas nedtonade, inte dolda (förslag i skissen, Adrian tyckte den såg "toppen" ut).
- Vinregistret har formulär plus import från kalkylark (Adrian).

## 6. Databasändring: `0002_wine_taste_profile.sql`

- `wines.body smallint`, `wines.sweetness smallint`, `wines.acidity smallint`, alla nullable med `check (x between 1 and 5)`.
- Ingen ändring i RLS. Kolumnerna följer `wines`-policyerna.
- pgTAP-test: värde 6 avvisas, null tillåts.

## 7. `/menu`

- Server component som hämtar aktiva viner (anon-klienten, RLS ger bara aktiva) med kolumnerna listan behöver. Inga saldon eller artikelnummer skickas till klienten utöver `is_sold_out`.
- Sidan förnyas med `revalidate = 60` (ISR) och på begäran (`revalidatePath('/menu')`) när admin sparar eller importerar. *Mitt val. Slutsålt från kassan syns då inom en minut. Realtime kan läggas till i lagerdelen om det behövs.*
- Klientkomponent för filter (stil, bara glas) och räknaren "N viner visas". Ordning inom grupp: viner på glas först, sedan namn.
- Stilgrupper i ordningen Bubbel, Vitt, Orange, Rosé, Rött, Sött, Alkoholfritt. Tomma grupper och filterknappar för stilar utan viner visas inte.
- Viner utan smakprofil visar inga staplar. Viner utan glaspris visar "Bara flaska".
- **Guiden** (`/menu/guide`): tre frågor enligt skissen.
  1. "Vad är du sugen på?": Något bubbligt, Vitt eller orange, Rött, Alkoholfritt, Överraska mig.
  2. "Lätt eller fylligt?": Lätt och friskt (2), Mittemellan (3), Fylligt (4).
  3. "Torrt eller med lite sötma?": Torrt (1), Lite sötma går bra (3).
  
  Urval: aktiva viner med `is_by_the_glass`, inte slutsålda, med smakprofil. Rosé räknas till "Vitt eller orange". "Överraska mig" tar alla stilar utom alkoholfritt. Sortering efter avstånd `|fyllighet − svar| + |sötma − svar|`, sedan namn. Högst tre förslag. Om färre än tre matchar stilen fylls listan på från övriga viner på glas med samma grundfilter. **Undantag: "Alkoholfritt" visar bara alkoholfria viner, även om det blir färre än tre**, med texten "Fråga personalen, vi har fler alkoholfria alternativ." Finns inget alls visas bara den texten. *Mitt val.* Svaren hålls i komponentens state, inget sparas.
- Footer med länk till integritetspolicy kommer i bokningsdelen.

## 8. Inloggning och skydd

- `/login`: e-post och lösenord via Supabase Auth (server action). *Mitt val, för att magiska länkar kräver mejlutskick som inte är uppsatt förrän i bokningsdelen.* Ingen självregistrering. Användare skapas enligt `docs/drift.md`.
- `proxy.ts`: förnyar sessionen och skickar ej inloggade från `/admin/*` till `/login?next=…`.
- `app/(admin)/admin/layout.tsx`: kräver en aktiv rad i `staff_profiles`. Annars en sida "Du har inte åtkomst". `/admin/wines` kräver dessutom `role = 'admin'`. Kontrollen görs på servern i varje sida och varje server action, inte bara i proxy.
- Utloggning i adminlayouten.
- `/admin` leder till `/admin/wines` tills bokningsdelen finns.

## 9. `/admin/wines`

Mobil och iPad först, samma mörka tema. Tabell på bred skärm, kort på smal.

- **Lista:** sök på namn, producent, druva och artikelnummer. Filter: stil, aktiva eller inaktiva. Kolumner: namn, stil, glaspris, flaskpris, TG flaska, saldo, aktiv. Listan hämtar `wines` med left join mot `v_wine_margins`, så viner utan inköpspris syns med TG "–".
- **Skapa och redigera** (`/admin/wines/new`, `/admin/wines/[id]`): alla fält i `wines` utom saldon och genererade kolumner, plus `wine_costs.purchase_price_ex_vat` (valfritt; utan pris finns ingen `wine_costs`-rad och TG visas som "–") och smakprofilen. Smakprofilen väljs med fem knappar per egenskap. TG visas live medan man skriver priser (beräknat i klienten med `venue_settings.vat_rate`, som i `v_wine_margins`).
- **Validering (zod, delad mellan klient och server):** `pos_sku` krävs och är unik (databasfelet 23505 visas som "Artikelnumret finns redan"), namn krävs, flaskpris ≥ 0, glaspris krävs när "säljs på glas" är ikryssat, årgång 1900–2100 eller tom, smakprofil 1–5 eller tom, druvor som kommaseparerad text till `text[]`.
- **Inaktivera** i stället för radera, eftersom lagerrörelser refererar vinet. Radering finns inte i UI.
- Saldo redigeras inte direkt. Startsaldo för ett nytt vin sätts med fältet "Antal flaskor i lager", och på redigeringssidan finns knappen **"Lägg till flaskor"** (inleverans). Båda anropar `record_stock_movement(..., 'restock', n)`. Det fulla lagergränssnittet kommer i del 3. *Mitt val, annars blir importerade och slutsålda viner kvar som "Slut för i kväll".*
- Efter varje sparning: `revalidatePath('/menu')`.

### Import

- `/admin/wines/import`: välj fil (.xlsx eller .csv) eller klistra in från kalkylark. Filen läses i webbläsaren (`read-excel-file` för .xlsx, `papaparse` för CSV och inklistrat). Inget laddas upp förrän användaren bekräftar.
- **Kolumnmatchning:** första raden är rubriker. Kända rubriker matchas automatiskt, skiftlägesokänsligt och på svenska eller engelska (t.ex. "Artikelnummer"/"SKU" → `pos_sku`, "Namn"/"Name" → `name`, "Pris flaska" → `bottle_price_inc_vat`, "Inköpspris" → `purchase_price_ex_vat`). Användaren kan ändra matchningen med en rullista per kolumn eller välja "Ignorera".
- **Förhandsvisning:** en rad per vin med status **Ny**, **Uppdateras** (samma `pos_sku` finns, ändrade fält markeras) eller **Fel** (med orsak). Rader med fel sparas inte.
- **Uppdatering skriver bara över fält som har ett värde i filen.** Tomma celler lämnar befintliga värden orörda.
- **Kolumnen "Antal flaskor"** (valfri) läggs till som inleverans (`restock`) för både nya och befintliga viner, och visas i förhandsvisningen som "+N flaskor". Saldot skrivs aldrig över. *Mitt val.*
- **Inköpspris** är valfritt. Har raden ett pris skapas eller uppdateras `wine_costs`, annars lämnas den orörd.
- **`is_active` och `is_by_the_glass`** kan importeras. Sant: ja, j, x, 1, true, yes. Falskt: nej, n, 0, false, no. Tom cell lämnar värdet orört. För nya viner är standard aktiv = ja och på glas = ja om glaspris finns. Ett annat värde ger Fel på raden. *Mitt val.*
- **Spara:** en server action tar emot de validerade raderna och sparar allt i en transaktion via en ny RPC `import_wines(p_rows jsonb)` (admin-only, security definer, upsert på `pos_sku` för `wines` och `wine_costs`). Den returnerar antal nya och uppdaterade. Max 500 rader per import.
- Viner som finns i registret men saknas i filen påverkas inte. *Mitt val, så att en ofullständig lista aldrig inaktiverar viner av misstag.*

## 10. Gemensam grund

- Next.js-projekt i repots rot (`app/` finns redan med README-filer, som behålls som dokumentation eller flyttas till `docs/routes.md`. *Lämnas till byggaren.*)
- Tailwind 4 med temat ovan som CSS-variabler, shadcn/ui-komponenter (button, input, select, table, dialog, toast) anpassade till temat. Fonter via `next/font/google`.
- `lib/supabase/{client,server,admin}.ts` enligt @supabase/ssr. Genererade typer i `lib/types/database.ts`.
- Svenska texter direkt i komponenterna. Ingen i18n-ram.
- Format: priser `125 kr`, decimalkomma.

## 11. Verifiering

- pgTAP för 0002 och `import_wines` (ny, uppdatering som bara skriver ifyllda fält, "Antal flaskor" ger restock-rörelse, rad utan pris skapar ingen `wine_costs`, staff nekas, anon nekas).
- Enhetstester (Vitest) för: guidens urval (inklusive att Alkoholfritt aldrig ger alkoholhaltiga viner), kolumnmatchning, radvalidering, TG-beräkning, filterlogik.
- End-to-end (Playwright) mot lokal Supabase med seed: `/menu` visar seed-vinerna utan JavaScript-fel, filter fungerar, guiden ger tre förslag, inloggning som admin, skapa vin, importera en CSV med en ny och en uppdaterad rad, staff nekas `/admin/wines`, ej inloggad skickas till `/login`.
- `next build` utan fel och `tsc --noEmit` rent.

## 12. Lämnas till byggaren

- Exakt komponentuppdelning, filnamn under `components/`, och vilka shadcn-komponenter som behövs.
- Hur README-filerna i `app/` hanteras.
- Detaljer i tabellens responsiva brytpunkter.
