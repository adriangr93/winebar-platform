# Marginalöversikten Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bygga `/admin/dashboard` som visar teoretisk och faktisk bruttomarginal mot målet 73 %, live ur databasen.

**Architecture:** En SQL-funktion `margin_overview(p_from, p_to)` räknar allt för perioden ur `inventory_movements`,
`movement_costs` (inköpspris per cl vid rörelsen) och `inventory_counts`. Vyn `v_price_targets` ger prislistan.
Sidan är serverrenderad och laddas om via Realtime på `inventory_movements`.

**Tech Stack:** Supabase Postgres (pgTAP), Next.js 16 App Router, Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-31-marginaloversikt-design.md`

## Global Constraints
- Bara admin: funktionen nekar annat än `is_admin()` med errcode 42501; `movement_costs` har RLS bara för admin.
- Moms `venue_settings.vat_rate`, mål `venue_settings.target_margin`, tidszon `venue_settings.timezone`.
- `unit_price_inc_vat` = pris per enhet (glas = 1 enhet, flaska = antal flaskor).
- Glas räknas på 15 cl. Prisförslag: flaska uppåt till hel tia, glas uppåt till hel femma.
- Binder kapital: lagervärde ≥ 1 000 kr och ingen försäljning på 60 dagar. Bästsäljare: topp 5 i sålda cl.
- Svensk text i UI, mörkt tema, touchytor ≥ 44 px (`min-h-11`).

## Review Focus
1. Retur av en del av en flaskförsäljning med flera flaskor: intäkt och kostnad minskar med återlämnad andel. (Task 1-test)
2. Inköpspriset ändras mellan två försäljningar: den första behåller sitt gamla pris. (Task 1-test)
3. Period utan försäljning: TG är null (visas "–"), inte 0. (Task 1-test, Task 2-test för formatering)
4. Försäljning utan pris räknas med listpris och räknas i `unpriced_sales`. (Task 1-test)
5. Ogiltiga eller omvända datum i URL:en faller tillbaka på "Denna vecka". (Task 2-test)

---

### Task 1: Databas (migration 0005)

**Files:** Create `supabase/migrations/0005_margin_overview.sql`, `supabase/tests/09_margin_overview.test.sql`.
Modify `lib/types/database.ts` (nya tabellen, vyn och funktionen).

**Interfaces — Produces:**
- `movement_costs(movement_id uuid pk, cost_per_cl_ex_vat numeric)`; trigger fyller vid insert; backfill.
- `v_price_targets` (security_invoker): `wine_id, pos_sku, name, style, is_active, purchase_price_ex_vat (null om saknas),
  bottle_price_inc_vat, glass_price_inc_vat, bottle_margin, glass_margin, target_margin,
  bottle_price_for_target, glass_price_for_target`.
- `margin_overview(p_from date, p_to date) returns jsonb` med nycklar:
  `period {from,to}`, `target_margin`, `current` och `previous` (var och en `{revenue_ex_vat, cogs_ex_vat,
  theoretical_profit, spoilage_cost, tasting_cost, count_variance, actual_profit, theoretical_margin, actual_margin,
  unpriced_sales, sales_count}`), `wines_missing_cost`, `variance_by_wine [{wine_id,name,spoilage_cost,tasting_cost,count_variance,total}]`,
  `assortment [{wine_id,name,style,glasses_sold,bottles_sold,cl_sold,revenue_ex_vat,profit,margin,stock_value,days_since_sale,is_bestseller,ties_up_capital}]`,
  `weekly [{week_start, revenue_ex_vat, theoretical_margin, actual_margin}]` (12 veckor till och med p_to).

- [ ] Skriv pgTAP-testerna: personal och anon nekas (42501); staff ser 0 rader i `movement_costs`; två flaskor à 500 kr
  med inköp 100 → intäkt 800, kostnad 200; retur av 1 flaska → intäkt 400, kostnad 100; prisändring efter första
  försäljningen påverkar inte den; glas utan pris räknas på listpris och `unpriced_sales = 1`; svinn 75 cl och provning
  15 cl dras av; inventering med `variance_value_ex_vat = -50` dras av; tom period ger `actual_margin` null;
  `v_price_targets` ger 470 kr per flaska och 95 kr per glas för inköp 100 kr (100/0,27×1,25 = 462,96 → 470; 20/0,27×1,25 = 92,59 → 95).
- [ ] Kör `scripts/test-db.sh supabase/tests/09_margin_overview.test.sql`, väntat: FAIL (funktionen saknas).
- [ ] Skriv migrationen. Lägg `inventory_movements` i `supabase_realtime`. `grant execute` på `margin_overview` till authenticated.
- [ ] Kör alla DB-tester, väntat: GRÖNT.
- [ ] Commit.

### Task 2: Hjälpfunktioner i `lib/margins.ts`

**Files:** Create `lib/margins.ts`, `lib/margins.test.ts`.

**Interfaces — Produces:**
- `resolvePeriod(sp: {preset?, from?, to?}, today: string): { preset: PeriodPreset; from: string; to: string }`,
  `PeriodPreset = "this_week" | "last_week" | "this_month" | "last_month" | "last_30" | "custom"`.
- `formatPercent(x: number | null): string` ("–" för null, "70,6 %"), `formatKr(x: number): string`.
- `marginTone(margin: number | null, target: number): "good" | "bad" | "none"`.

- [ ] Tester: måndag som veckostart (`today = "2026-12-31"` ger denna vecka 2026-12-28–2026-12-31, förra veckan
  2026-12-21–2026-12-27, förra månaden 2026-11-01–2026-11-30); omvända eller ogiltiga datum → this_week;
  `formatPercent(null) === "–"`.
- [ ] Implementera, kör `npx vitest run lib/margins.test.ts`, commit.

### Task 3: Sidan `/admin/dashboard`

**Files:** Create `app/(admin)/admin/dashboard/page.tsx`, `period-picker.tsx`, `trend-chart.tsx`,
`movements-live.tsx`. Modify `app/(admin)/admin/layout.tsx` (länk "Översikt" för admin), `app/(admin)/admin/page.tsx`
(admin → `/admin/dashboard`), `app/(admin)/admin/dashboard/README.md`.

- [ ] Sidan: `requireAdmin()`, hämtar `rpc("margin_overview")` och `v_price_targets`, renderar nyckeltal, brygga,
  avvikelser, trend (SVG), sortiment (sortering via `?sort=`), prislista, tomt läge enligt specen.
- [ ] `MovementsLive`: som `LiveRefresh`, kanal på `inventory_movements` insert.
- [ ] `npm run typecheck && npm run lint && npm test`, commit.

### Task 4: Testförsäljning, E2E och dokumentation

**Files:** Create `scripts/demo-sales.sql`, `e2e/dashboard.spec.ts`. Modify `README.md`, `docs/drift.md`.

- [ ] `demo-sales.sql`: 12 veckors försäljning via `record_glass_sale`/`record_bottle_sale` med bakdaterad `created_at`,
  plus svinn, provning och en inventering. Varning överst: aldrig mot produktion.
- [ ] E2E: admin ser rubriken "Översikt" och prislistan; personal skickas till no-access.
- [ ] Kör E2E mot lokal Supabase, ta skärmbilder i iPad-storlek, commit.
