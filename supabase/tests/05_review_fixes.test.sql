-- Fynd från slutgranskningen
begin;
set search_path = public, extensions;
select plan(9);

-- 1. Personalens bokning hamnar inte ute utanför säsong
insert into tables (id, name, capacity, zone, sort_order) values
  ('00000000-0000-0000-0000-0000000000a9','I2',2,'indoor',1),
  ('00000000-0000-0000-0000-0000000000b9','O2',2,'outdoor',2);
update venue_settings set outdoor_season_start = null, outdoor_season_end = null;
select staff_create_booking('2027-01-12','18:00',2,'A');
select is((select staff_create_booking('2027-01-12','18:00',2,'B')->>'status'), 'waitlist',
          'personalens bokning läggs inte på uteservering utanför säsong');
select is((select staff_create_booking('2027-01-12','18:00',2,'C', p_table_id => '00000000-0000-0000-0000-0000000000b9')->>'table_name'), 'O2',
          'personal kan ändå välja ett utebord uttryckligen');

-- 2. Längdgränser och tak per gäst och dag
select throws_ok(format($$select create_booking(current_date + 9 - extract(isodow from current_date)::int + 7, '18:00', 2, %L, 'x@y.se', '070')$$, repeat('a', 101)),
                 '22023', null, 'för långt namn avvisas');
select throws_ok(format($$select create_booking(current_date + 9 - extract(isodow from current_date)::int + 7, '18:00', 2, 'X', 'x@y.se', '070', %L)$$, repeat('a', 501)),
                 '22023', null, 'för långa anteckningar avvisas');
select create_booking(current_date + 9 - extract(isodow from current_date)::int + 7, '18:00', 2, 'X', 'spam@y.se', '070');
select create_booking(current_date + 9 - extract(isodow from current_date)::int + 7, '19:00', 2, 'X', 'SPAM@y.se', '071');
select throws_ok($$select create_booking(current_date + 9 - extract(isodow from current_date)::int + 7, '20:00', 2, 'X', 'spam@y.se', '072')$$,
                 '22023', null, 'högst två aktiva bokningar per e-post och dag');

-- 3. Nya funktioner blir inte körbara för anon
create function public.zz_new_fn() returns int language sql as 'select 1';
select ok(not has_function_privilege('anon', 'public.zz_new_fn()', 'execute'), 'nya funktioner är stängda för anon som standard');

-- 4. Delretur
insert into wines (id, pos_sku, name, style, bottle_price_inc_vat, stock_bottles_sealed) values
  ('00000000-0000-0000-0000-000000000099','P1','Retur','red',500,10);
select record_bottle_sale('00000000-0000-0000-0000-000000000099', 3, 'S1');
select is((select (record_pos_refund('S1', 'R1', 1))->>'stock_bottles_sealed')::int, 8, 'delretur av en flaska av tre');
select is((select (record_pos_refund('S1', 'R2', 1))->>'stock_bottles_sealed')::int, 9, 'en andra delretur räknas också');
select is((select (record_pos_refund('S1', 'R3'))->>'stock_bottles_sealed')::int, 10, 'retur utan antal tar resten, aldrig mer än sålt');

select * from finish();
rollback;
