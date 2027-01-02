-- =============================================================================
-- Testförsäljning för marginalöversikten. ENDAST LOKALT, aldrig mot produktion.
--
-- Fyller den lokala databasen med cirka 12 veckors påhittad försäljning, svinn,
-- personalprovning och en inventering, så att /admin/dashboard går att prova
-- innan kassan är kopplad. Bygger på viner från seed.sql och lägger till två
-- demoviner: ett som ligger under målet och ett som binder kapital.
--
-- Kör (efter `npx supabase db reset`):
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f scripts/demo-sales.sql
--
-- Rörelserna skrivs direkt i tabellen med bakdaterad tid och ändrar inte saldot.
-- Allt är märkt "DEMO" och tas bort med `npx supabase db reset`.
-- =============================================================================

begin;

do $$
begin
  if exists (select 1 from public.inventory_movements where note = 'DEMO') then
    raise exception 'Testförsäljningen finns redan. Kör npx supabase db reset först.';
  end if;
end;
$$;

select setseed(0.42);

-- Två demoviner: Chablis är för billigt satt (under 73 %), Barolo har stått oläst i lagret.
with w as (
  insert into public.wines (pos_sku, name, producer, vintage, country, region, grapes, style,
                            bottle_price_inc_vat, glass_price_inc_vat, is_by_the_glass, stock_bottles_sealed, created_at)
  values
    ('DEMO1', 'Chablis (demo)', 'Domaine Démo', 2023, 'Frankrike', 'Bourgogne', '{Chardonnay}', 'white', 560, 130, true, 18, now() - interval '1 year'),
    ('DEMO2', 'Barolo (demo)', 'Cantina Demo', 2019, 'Italien', 'Piemonte', '{Nebbiolo}', 'red', 1200, null, false, 9, now() - interval '1 year')
  returning id, pos_sku
)
insert into public.wine_costs (wine_id, purchase_price_ex_vat)
select id, case pos_sku when 'DEMO1' then 145 else 260 end from w;

-- Försäljning tisdag–lördag de senaste 12 veckorna, 18–23.
-- Glasvinerna säljer 4–14 glas per kväll, flaskor 0–2. Ibland rabatt (personalpris, bjudning).
insert into public.inventory_movements (wine_id, created_at, movement_type, quantity_cl, unit_price_inc_vat, note)
select w.id,
       d + time '18:00' + (random() * interval '5 hours'),
       'pos_sale_glass', -15,
       case when random() < 0.06 then round(w.glass_price_inc_vat * 0.5) else w.glass_price_inc_vat end,
       'DEMO'
  from generate_series(current_date - 83, current_date - 1, interval '1 day') d
  cross join public.wines w
  cross join lateral generate_series(1, 4 + floor(0 * extract(day from d) + random() * (case w.pos_sku when 'V002' then 14 when 'DEMO1' then 12 else 9 end))::int) n
 where extract(isodow from d) between 2 and 6
   and w.is_by_the_glass and w.glass_price_inc_vat is not null;

insert into public.inventory_movements (wine_id, created_at, movement_type, quantity_cl, unit_price_inc_vat, note)
select w.id, d + time '19:00' + (random() * interval '4 hours'), 'pos_sale_bottle', -w.bottle_size_cl, w.bottle_price_inc_vat, 'DEMO'
  from generate_series(current_date - 83, current_date - 1, interval '1 day') d
  cross join public.wines w
  cross join lateral generate_series(1, floor(random() * 2.4 + 0 * extract(day from d) + 0 * w.bottle_size_cl)::int) n
 where extract(isodow from d) between 2 and 6
   and w.pos_sku <> 'DEMO2'
   and n > 0;

-- Svinn: en korkad eller oxiderad flaska då och då, och slattar i slutet av kvällen.
insert into public.inventory_movements (wine_id, created_at, movement_type, quantity_cl, note)
select w.id, d + time '23:30', 'spoilage', case when random() < 0.3 then -w.bottle_size_cl else -(10 + floor(random() * 30)) end, 'DEMO'
  from generate_series(current_date - 83, current_date - 1, interval '1 day') d
  cross join public.wines w
 where extract(isodow from d) between 2 and 6 and w.is_by_the_glass and random() < 0.12;

-- Personalprovning inför helgen.
insert into public.inventory_movements (wine_id, created_at, movement_type, quantity_cl, note)
select w.id, d + time '16:30', 'staff_tasting', -7.5, 'DEMO'
  from generate_series(current_date - 83, current_date - 1, interval '1 day') d
  cross join public.wines w
 where extract(isodow from d) = 5 and w.is_by_the_glass;

-- Barolo såldes senast för fyra månader sedan (binder kapital).
insert into public.inventory_movements (wine_id, created_at, movement_type, quantity_cl, unit_price_inc_vat, note)
select id, now() - interval '120 days', 'pos_sale_bottle', -75, 1200, 'DEMO' from public.wines where pos_sku = 'DEMO2';

-- Månadsinventering för fyra veckor sedan: det fattas vin (spill, generösa glas).
insert into public.inventory_counts (count_date, wine_id, expected_bottles, counted_bottles, expected_open_cl, counted_open_cl, variance_value_ex_vat)
select current_date - 28, w.id, w.stock_bottles_sealed, w.stock_bottles_sealed, 60 + v.missing_cl, 60,
       round(-v.missing_cl / w.bottle_size_cl * c.purchase_price_ex_vat, 2)
  from public.wines w
  join public.wine_costs c on c.wine_id = w.id
  join (values ('V001', 90), ('V002', 140), ('V003', 45), ('V004', 60), ('DEMO1', 120)) v(sku, missing_cl) on v.sku = w.pos_sku;

-- Rörelserna bakdaterades efter att inköpspriset sparades, så movement_costs är redan ifylld.
select count(*) as demo_movements from public.inventory_movements where note = 'DEMO';

commit;
