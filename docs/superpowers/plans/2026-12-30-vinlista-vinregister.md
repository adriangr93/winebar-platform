# Vinlista och vinregister: byggplan

> **För agenter:** Använd superpowers:subagent-driven-development eller superpowers:executing-plans. Stegen använder kryssrutor (`- [ ]`).

**Mål:** `/menu` med filter och guide, `/admin/wines` med formulär, "Lägg till flaskor" och import, plus Next.js-grunden med inloggning.

**Arkitektur:** Next.js 16 App Router. Server components hämtar data via `@supabase/ssr`. Server actions skriver efter zod-validering. Ren logik (filter, guide, import, TG) ligger i `lib/` som rena funktioner med Vitest-tester. Databaslogik ligger i SQL-RPC:er med pgTAP.

**Stack:** next 16.5, react 19.3, @supabase/ssr 0.12, supabase-js 2.121, tailwindcss 4.3, shadcn 4, zod 4.6, read-excel-file 9, papaparse 5.7, vitest 5, @playwright/test 1.66.

**Spec:** `docs/superpowers/specs/2026-12-30-vinlista-vinregister-design.md`

## Globala krav
- Tema: bakgrund #17131A, text #F3EDE6, dämpad text #CFC3CB / #B8AAB4, kort #211A26, kant #4A3B52, accent #E8B07A, rubriker Fraunces, brödtext Inter, touchytor ≥ 44 px.
- All text på svenska. Priser som `125 kr`.
- Sessionsskydd i `proxy.ts` (Next 16). Rollkontroll på servern i varje admin-sida och action.
- Staff ser aldrig inköpspris eller TG.
- `revalidatePath('/menu')` efter varje ändring av viner.

## Granskningsfokus
1. Excel-fil med rubriker på annan rad än första, eller tomma rader mitt i. Väntat: tomma rader hoppas över, och rubrikfel ger ett tydligt meddelande. Testas i uppgift 5 (`parseRows` hoppar över tomma rader).
2. Decimalkomma och "kr" i priser från svenska kalkylark ("125,50 kr"). Väntat: tolkas som 125.5. Testas i uppgift 5 (`parsePrice`).
3. En gäst väljer "Alkoholfritt" i guiden när inga alkoholfria viner finns. Väntat: inget alkoholhaltigt visas, bara hänvisning till personalen. Testas i uppgift 3.
4. Staff-användare öppnar `/admin/wines`. Väntat: "Du har inte åtkomst", inga inköpspriser i HTML. Testas i uppgift 6 (E2E).
5. Samma artikelnummer två gånger i en importfil. Väntat: den andra raden får Fel "Dubblett i filen". Testas i uppgift 5.

---

### Uppgift 1: Next.js-grund, tema, inloggning och adminskydd
**Filer:** `package.json`, `next.config.ts`, `tsconfig.json`, `app/layout.tsx`, `app/globals.css`, `proxy.ts`, `lib/supabase/{client,server,admin}.ts`, `lib/auth.ts`, `app/login/{page.tsx,actions.ts}`, `app/(admin)/admin/{layout.tsx,page.tsx}`, `components/ui/*` (shadcn), `vitest.config.ts`, `lib/auth.test.ts`
**Producerar:** `getStaff(): Promise<{userId, role: 'admin'|'staff', displayName} | null>`, `requireStaff()` och `requireAdmin()` (kastar redirect eller returnerar profil), `createServerClient()` och `createBrowserClient()`.
- [ ] Test: `accessFor(profile)` ger `'none'` för null eller inaktiv, `'staff'` och `'admin'` för respektive roll. `canOpen('/admin/wines', 'staff') === false`.
- [ ] Implementera. `npm run build` och `npx tsc --noEmit` ska vara rena. Committa.

### Uppgift 2: Migration 0002 och `import_wines`
**Filer:** `supabase/migrations/0002_wine_taste_profile.sql`, `supabase/tests/06_taste_import.test.sql`
**Producerar:** kolumnerna `wines.body`, `wines.sweetness` och `wines.acidity` (smallint 1–5, nullable). `import_wines(p_rows jsonb) returns jsonb {created, updated}` (admin eller servicerollen). Varje rad: `pos_sku` (krav), valfria fält enligt spec §9. Null betyder orört vid uppdatering. `purchase_price_ex_vat` upsertar `wine_costs`. `add_bottles > 0` ger `restock`. Max 500 rader.
- [ ] pgTAP: 6 avvisas och null tillåts. En ny rad skapar vin plus kostnad. En uppdatering med bara `bottle_price_inc_vat` lämnar namnet orört. `add_bottles` 6 ger +6 och en restock-rörelse. En rad utan pris skapar ingen `wine_costs`. Staff och anon får 42501. 501 rader ger 22023.
- [ ] Rött, implementera, grönt, committa.

### Uppgift 3: `/menu` och guiden
**Filer:** `lib/menu.ts`, `lib/menu.test.ts`, `app/(public)/menu/{page.tsx,menu-list.tsx}`, `app/(public)/menu/guide/{page.tsx,guide.tsx}`, `components/menu/*`
**Producerar:** typ `MenuWine {id,name,producer,vintage,country,region,grapes,style,tastingNotes,glassPrice,bottlePrice,isByTheGlass,isSoldOut,body,sweetness,acidity}`. `groupByStyle(wines): {style,title,wines}[]` (ordning Bubbel, Vitt, Orange, Rosé, Rött, Sött, Alkoholfritt; glas först, sedan namn). `filterWines(wines, {style:'all'|WineStyle, glassOnly})`. `pickGuide(wines, {choice:'sparkling'|'white'|'red'|'non_alcoholic'|'any', body:2|3|4, sweet:1|3}): {wines: MenuWine[], askStaff: boolean}`.
- [ ] Test `pickGuide`: väljer bara på glas, ej slutsålda, med smakprofil. Rosé och orange räknas till 'white'. 'any' utesluter alkoholfritt. Påfyllning till tre från andra stilar. 'non_alcoholic' fylls aldrig på och ger `askStaff` true när det blir färre än tre. Sortering efter avstånd, sedan namn.
- [ ] Test `groupByStyle` och `filterWines`.
- [ ] Sidor enligt skisserna, `revalidate = 60`. Committa.

### Uppgift 4: `/admin/wines` lista, formulär och flaskor
**Filer:** `lib/wines.ts`, `lib/wines.test.ts`, `app/(admin)/admin/wines/{page.tsx,new/page.tsx,[id]/page.tsx,actions.ts,wine-form.tsx}`
**Producerar:** `wineSchema` (zod) och `WineInput`. `grossMargin(priceIncVat, costExVat, vatRate, cl?, bottleCl?): number|null`. Actions `saveWine(formData)`, `addBottles(wineId, n)` och `setActive(wineId, bool)`.
- [ ] Test: TG 500 kr / 100 kr ger 0.75, glas 125 kr / 100 kr / 15 av 75 cl ger 0.8, utan kostnad ger null. Schemat kräver glaspris när på glas, årgång 1899 avvisas, druvor "Gamay, Pinot" blir ['Gamay','Pinot'], smakprofil 0 avvisas.
- [ ] Sidor och actions. 23505 visas som "Artikelnumret finns redan". Committa.

### Uppgift 5: Import
**Filer:** `lib/import.ts`, `lib/import.test.ts`, `app/(admin)/admin/wines/import/{page.tsx,importer.tsx,actions.ts}`
**Producerar:** `matchHeader(h): ImportField|null`, `parsePrice(s): number|null`, `parseBool(s): boolean|null|'invalid'`, `parseRows(table: string[][], mapping): ParsedRow[]` (`{row, data, errors}`), `diffRows(parsed, existing): PreviewRow[]` (`status: 'new'|'update'|'error'`, `changes: string[]`, `addBottles`).
- [ ] Test: "Artikelnummer", "SKU" och "art.nr" ger pos_sku. "Pris flaska" ger bottle_price_inc_vat. `parsePrice('125,50 kr')` ger 125.5 och `parsePrice('')` ger null. `parseBool('x')` ger true, `'nej'` false, `''` null och `'kanske'` 'invalid'. Tomma rader hoppas över. Dubblett-SKU ger fel "Dubblett i filen". Saknad SKU ger fel. Diff markerar bara ändrade, ifyllda fält.
- [ ] Sida (fil eller inklistrat, matchning, förhandsvisning) och action som anropar `import_wines`. Committa.

### Uppgift 6: E2E och avslut
**Filer:** `playwright.config.ts`, `e2e/*.spec.ts`, `supabase/seed.sql` (lägg till smakprofil, användare admin och staff för lokal test), README
- [ ] E2E mot lokal Supabase: menyn visar seed-vinerna, filtret Rött fungerar, guiden ger förslag, admin loggar in och skapar ett vin som syns i menyn, CSV-import med en ny och en uppdaterad rad, staff nekas `/admin/wines`, ej inloggad skickas till `/login`.
- [ ] `npm run build`, `npx tsc --noEmit`, `npx vitest run` och `scripts/test-db.sh` är gröna. Committa.
