-- 0004: leverans med flera viner
begin;
set search_path = public, extensions;
select plan(8);

insert into wines (id, pos_sku, name, style, bottle_price_inc_vat, stock_bottles_sealed) values
  ('00000000-0000-0000-0000-0000000000d1','D1','Levvin ett','red',500,1),
  ('00000000-0000-0000-0000-0000000000d2','D2','Levvin två','white',450,0);

select is(record_delivery('[{"wine_id":"00000000-0000-0000-0000-0000000000d1","bottles":6},{"wine_id":"00000000-0000-0000-0000-0000000000d2","bottles":12},{"wine_id":"00000000-0000-0000-0000-0000000000d2","bottles":0}]'::jsonb, 'Följesedel 123'),
  2, 'två viner fick inleverans, raden med 0 hoppas över');
select results_eq($$select stock_bottles_sealed from wines where pos_sku in ('D1','D2') order by pos_sku$$, $$values (7), (12)$$, 'saldot ökade');
select is((select count(*)::int from inventory_movements m join wines w on w.id = m.wine_id where w.pos_sku in ('D1','D2') and m.movement_type = 'restock' and m.note = 'Följesedel 123'), 2, 'en restock-rörelse per vin med noteringen');

select throws_ok($$select record_delivery('[{"wine_id":"00000000-0000-0000-0000-0000000000d1","bottles":0}]'::jsonb)$$, '22023', null, 'tom leverans nekas');
select throws_ok($$select record_delivery('[{"wine_id":"00000000-0000-0000-0000-0000000000d1","bottles":2},{"wine_id":"00000000-0000-0000-0000-0000000000d2","bottles":-1}]'::jsonb)$$, '22023', null, 'negativt antal nekas');
select is((select stock_bottles_sealed from wines where pos_sku = 'D1'), 7, 'en nekad leverans sparar ingenting (en transaktion)');

select ok(not has_function_privilege('anon', 'record_delivery(jsonb, text)', 'execute'), 'anon får inte köra record_delivery');
select ok(has_function_privilege('authenticated', 'record_delivery(jsonb, text)', 'execute'), 'inloggade får köra record_delivery (behörigheten prövas i funktionen)');

select * from finish();
rollback;
