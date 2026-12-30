-- 0002: smakprofil och import_wines
begin;
set search_path = public, extensions;
select plan(12);

select throws_ok($$insert into wines (pos_sku, name, style, bottle_price_inc_vat, body) values ('X1','x','red',100,6)$$, '23514', null, 'fyllighet 6 avvisas');
select lives_ok($$insert into wines (pos_sku, name, style, bottle_price_inc_vat, body, sweetness, acidity) values ('X2','x','red',100,null,1,5)$$, 'null och 1–5 tillåts');

insert into wines (pos_sku, name, producer, style, bottle_price_inc_vat) values ('OLD','Gammalt namn','Prod','red',400);

create temp table r as select import_wines('[
  {"pos_sku":"NEW1","name":"Nytt vin","style":"white","bottle_price_inc_vat":500,"glass_price_inc_vat":120,"is_by_the_glass":true,"purchase_price_ex_vat":100,"body":2,"sweetness":1,"acidity":4,"grapes":["Riesling"],"add_bottles":6},
  {"pos_sku":"OLD","bottle_price_inc_vat":450},
  {"pos_sku":"NOCOST","name":"Utan pris","style":"red","bottle_price_inc_vat":300}
]'::jsonb) res;
grant select on r to anon, authenticated;

select is((select res->>'created' from r), '2', 'två nya viner');
select is((select res->>'updated' from r), '1', 'ett uppdaterat vin');
select results_eq($$select name, producer, bottle_price_inc_vat from wines where pos_sku='OLD'$$,
                  $$values ('Gammalt namn'::text, 'Prod'::text, 450.00::numeric(10,2))$$, 'uppdatering skriver bara ifyllda fält');
select is((select c.purchase_price_ex_vat from wine_costs c join wines w on w.id=c.wine_id where w.pos_sku='NEW1'), 100.00::numeric(10,2), 'inköpspris sparas');
select is((select stock_bottles_sealed from wines where pos_sku='NEW1'), 6, 'antal flaskor läggs till');
select is((select count(*)::int from inventory_movements m join wines w on w.id=m.wine_id where w.pos_sku='NEW1' and movement_type='restock'), 1, 'inleverans loggas');
select is((select count(*)::int from wine_costs c join wines w on w.id=c.wine_id where w.pos_sku='NOCOST'), 0, 'rad utan pris skapar ingen kostnad');
select throws_ok($$select import_wines((select jsonb_agg(jsonb_build_object('pos_sku','S'||g,'name','x','style','red','bottle_price_inc_vat',1)) from generate_series(1,501) g))$$,
                 '22023', null, 'fler än 500 rader avvisas');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select import_wines('[]'::jsonb)$$, '42501', null, 'anon nekas');
reset role;
insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111');
insert into staff_profiles (user_id, display_name, role) values ('11111111-1111-1111-1111-111111111111','S','staff');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$select import_wines('[]'::jsonb)$$, '42501', null, 'staff nekas');
reset role;

select * from finish();
rollback;
