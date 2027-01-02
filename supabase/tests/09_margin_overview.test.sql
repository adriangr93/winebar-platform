-- 0005: marginalöversikten
begin;
set search_path = public, extensions;
select plan(24);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111','staff@bar.se'),
  ('22222222-2222-2222-2222-222222222222','admin@bar.se');
insert into staff_profiles (user_id, display_name, role, is_active) values
  ('11111111-1111-1111-1111-111111111111','Sara','staff',true),
  ('22222222-2222-2222-2222-222222222222','Adrian','admin',true);

-- M1: flaska 500 kr, glas 125 kr, inköp 100 kr (75 cl). M2: saknar inköpspris.
insert into wines (id, pos_sku, name, style, bottle_price_inc_vat, glass_price_inc_vat, is_by_the_glass, stock_bottles_sealed, created_at) values
  ('00000000-0000-0000-0000-0000000009a1','M1','Marginalvin','red',500,125,true,20, now() - interval '1 year'),
  ('00000000-0000-0000-0000-0000000009a2','M2','Utan inköp','white',400,null,false,5, now()),
  ('00000000-0000-0000-0000-0000000009a3','M3','Lagervin','red',900,null,false,12, now() - interval '1 year');
insert into wine_costs (wine_id, purchase_price_ex_vat) values
  ('00000000-0000-0000-0000-0000000009a1', 100),
  ('00000000-0000-0000-0000-0000000009a3', 200);

create temp table d as select (now() at time zone 'Europe/Stockholm')::date as today;
grant select on d to authenticated;

-- Två flaskor à 500 kr: intäkt 2 × 400 = 800 exkl. moms, kostnad 200.
select record_bottle_sale('00000000-0000-0000-0000-0000000009a1', 2, 'S1', 500);
select is((select cost_per_cl_ex_vat from movement_costs mc join inventory_movements m on m.id = mc.movement_id where m.external_ref = 'S1'),
          round(100 / 75.0, 6), 'inköpspris per cl sparas på försäljningen');

-- Inköpspriset höjs. Försäljningen ovan behåller sitt gamla pris.
update wine_costs set purchase_price_ex_vat = 150 where wine_id = '00000000-0000-0000-0000-0000000009a1';
select record_glass_sale('00000000-0000-0000-0000-0000000009a1', 15, 'S2', null);  -- utan pris → listpris 125

-- ---------- personal och anon ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$select margin_overview((select today from d), (select today from d))$$, '42501', null, 'personal nekas margin_overview');
select is((select count(*)::int from movement_costs), 0, 'personal ser inga rader i movement_costs');
select ok((select bool_and(purchase_price_ex_vat is null) from v_price_targets), 'personal ser inga inköpspriser i v_price_targets');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select margin_overview(current_date, current_date)$$, '42501', null, 'anon nekas margin_overview');
reset role;

-- ---------- admin ----------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
create temp table r1 as select margin_overview(today, today) as j from d;
select is((select (j->'current'->>'revenue_ex_vat')::numeric from r1), 900.00, 'intäkt = 800 (två flaskor) + 100 (glas på listpris)');
select is((select (j->'current'->>'cogs_ex_vat')::numeric from r1), 230.00, 'kostnad = 200 (gammalt inköpspris) + 30 (nytt, 15 cl)');
select is((select (j->'current'->>'unpriced_sales')::int from r1), 1, 'en försäljning saknar pris');
select is((select (j->'current'->>'theoretical_margin')::numeric from r1), round(670 / 900.0, 4), 'teoretisk TG');
select is((select (j->>'wines_missing_cost')::int from r1), 1, 'ett aktivt vin saknar inköpspris');

-- Retur av en av de två flaskorna: intäkt −400, kostnad −100 (ursprungets pris).
select record_pos_refund('S1', 'R1', 1);
-- Svinn 75 cl (150 kr) och provning 15 cl (30 kr) med nya inköpspriset.
select record_stock_movement('00000000-0000-0000-0000-0000000009a1', 'spoilage', 1, 0, 'Korkat');
select record_stock_movement('00000000-0000-0000-0000-0000000009a1', 'staff_tasting', 0, 15, null);
-- Inventering: fattas 25 cl → −50 kr.
select submit_inventory_count((select today from d),
  jsonb_build_array(jsonb_build_object('wine_id','00000000-0000-0000-0000-0000000009a1',
    'counted_bottles', (select stock_bottles_sealed from wines where pos_sku = 'M1'),
    'counted_open_cl', (select stock_open_cl from wines where pos_sku = 'M1') - 25)));

create temp table r2 as select margin_overview(today, today) as j from d;
select is((select (j->'current'->>'revenue_ex_vat')::numeric from r2), 500.00, 'returen drar av 400 från intäkten');
select is((select (j->'current'->>'cogs_ex_vat')::numeric from r2), 130.00, 'returen drar av 100 från kostnaden');
select is((select (j->'current'->>'spoilage_cost')::numeric from r2), 150.00, 'svinn 75 cl × 2 kr');
select is((select (j->'current'->>'tasting_cost')::numeric from r2), 30.00, 'provning 15 cl × 2 kr');
select is((select (j->'current'->>'count_variance')::numeric from r2), -50.00, 'inventeringen fattas 50 kr');
select is((select (j->'current'->>'actual_profit')::numeric from r2), 140.00, 'faktisk = 500 − 130 − 150 − 30 − 50');
select is((select (j->'current'->>'actual_margin')::numeric from r2), 0.2800, 'faktisk TG 28 %');
select is((select (j->'variance_by_wine'->0->>'total')::numeric from r2), 230.00, 'avvikelse per vin = 150 + 30 + 50');

-- Sortimentet
select is((select (e->>'bottles_sold')::numeric from r2, jsonb_array_elements(j->'assortment') e where e->>'name' = 'Marginalvin'), 1.0, 'netto en såld flaska');
select ok((select (e->>'is_bestseller')::boolean from r2, jsonb_array_elements(j->'assortment') e where e->>'name' = 'Marginalvin'), 'bästsäljare');
select ok((select (e->>'ties_up_capital')::boolean from r2, jsonb_array_elements(j->'assortment') e where e->>'name' = 'Lagervin'),
          'Lagervin (12 × 200 kr, aldrig sålt, äldre än 60 dagar) binder kapital');

-- Tom period och trend
create temp table r3 as select margin_overview(today - 400, today - 380) as j from d;
select ok((select j->'current'->'actual_margin' = 'null'::jsonb from r3), 'tom period ger TG null');
select is((select jsonb_array_length(j->'weekly') from r2), 12, 'trenden har 12 veckor');

-- Prislistan: inköp 150 → flaska 150/0,27×1,25 = 694,44 → 700; glas 30/0,27×1,25 = 138,89 → 140.
select is((select bottle_price_for_target || '/' || glass_price_for_target from v_price_targets where pos_sku = 'M1'),
          '700/140', 'pris som krävs för 73 % avrundas uppåt till tia och femma');

select * from finish();
rollback;
