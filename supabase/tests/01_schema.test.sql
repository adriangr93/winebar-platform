-- Uppgift 1: basschema, constraints och triggers
begin;
set search_path = public, extensions;
select plan(13);

select has_table('public', t, 'tabell ' || t || ' finns')
from unnest(array['staff_profiles','venue_settings','wines','wine_costs','inventory_movements',
                  'inventory_counts','tables','bookings','pos_unmatched_events']) t;

insert into wines (pos_sku, name, style, bottle_price_inc_vat, stock_bottles_sealed, stock_open_cl)
values ('T1','Test 1','red',500,0,10), ('T2','Test 2','red',500,0,15), ('T3','Test 3','red',500,1,0);

select results_eq(
  $$select pos_sku, is_sold_out from wines where pos_sku in ('T1','T2','T3') order by pos_sku$$,
  $$values ('T1'::text, true), ('T2', false), ('T3', false)$$,
  'is_sold_out följer regeln 0 flaskor och under 15 cl');

select throws_ok(
  $$insert into wines (pos_sku, name, style, bottle_price_inc_vat, is_by_the_glass) values ('T4','x','red',500,true)$$,
  '23514', null, 'glaspris krävs när vinet säljs på glas');

insert into tables (id, name, capacity, zone) values ('00000000-0000-0000-0000-0000000000a1','A1',2,'indoor');
insert into bookings (booking_date, start_time, end_time, party_size, table_id, guest_name, status)
values ('2027-01-05','18:00','20:00',2,'00000000-0000-0000-0000-0000000000a1','Anna','cancelled');
insert into bookings (booking_date, start_time, end_time, party_size, table_id, guest_name, status)
values ('2027-01-05','18:00','20:00',2,'00000000-0000-0000-0000-0000000000a1','Bo','confirmed');

select throws_ok(
  $$insert into bookings (booking_date, start_time, end_time, party_size, table_id, guest_name, status)
    values ('2027-01-05','19:00','21:00',2,'00000000-0000-0000-0000-0000000000a1','Cia','confirmed')$$,
  '23P01', null, 'överlappande bokning på samma bord stoppas');

update wines set updated_at = now() - interval '1 day' where pos_sku = 'T3';
update wines set name = 'Test 3b' where pos_sku = 'T3';
select ok((select updated_at > now() - interval '1 minute' from wines where pos_sku='T3'), 'updated_at sätts av trigger');

select * from finish();
rollback;
