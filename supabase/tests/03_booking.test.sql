-- Uppgift 4: boknings-RPC:er
begin;
set search_path = public, extensions;
select plan(16);

-- Nästa tisdag, minst 7 dagar fram.
create temp table d as
  select (current_date + (((2 - extract(isodow from current_date)::int + 7) % 7) + 7))::date as tue;

insert into tables (id, name, capacity, zone, bookable_online, sort_order) values
  ('00000000-0000-0000-0000-0000000000a2','A2',2,'indoor',true,1),
  ('00000000-0000-0000-0000-0000000000b4','B4',4,'indoor',true,2),
  ('00000000-0000-0000-0000-0000000000d2','D2',2,'indoor',false,3),
  ('00000000-0000-0000-0000-0000000000c4','U4',4,'outdoor',true,4);

create temp table r1 as select create_booking((select tue from d), '18:00', 2, 'Anna', 'anna@example.se', '0701', null, null) r;
select is((select r->>'table_name' from r1), 'A2', 'två personer får minsta passande bord');
select is((select r->>'status' from r1), 'confirmed', 'bokningen bekräftas');
select is((select r->>'end_time' from r1), '20:00:00', 'sittningstiden är 2 h');

select is((select create_booking((select tue from d), '18:30', 2, 'Bo', 'bo@example.se', '0702')->>'table_name'), 'B4',
          'nästa sällskap får B4, inte drop-in-bordet D2');

create temp table r3 as select create_booking((select tue from d), '19:00', 2, 'Cia', 'cia@example.se', '0703') r;
select is((select r->>'status' from r3), 'waitlist', 'fullt inne och ingen säsong ute ger väntelista');
select is((select (r->>'table_name') is null from r3), true, 'väntelista har inget bord');

update venue_settings set outdoor_season_start = (select tue from d) - 1, outdoor_season_end = (select tue from d) + 1;
select is((select create_booking((select tue from d), '19:00', 3, 'Dan', 'dan@example.se', '0704', null, 'outdoor')->>'table_name'), 'U4',
          'under säsong och med önskad zon ute blir det U4');

select throws_ok($$select create_booking((select tue from d) - 1, '18:00', 2, 'Eva', 'eva@example.se', '0705')$$, '22023', null, 'måndag avvisas');
select throws_ok($$select create_booking((select tue from d), '22:00', 2, 'Eva', 'eva@example.se', '0705')$$, '22023', null, 'tid efter sista bokning avvisas');
select throws_ok($$select create_booking((select tue from d), '18:00', 9, 'Eva', 'eva@example.se', '0705')$$, '22023', null, 'för stort sällskap avvisas');
select throws_ok($$select create_booking(current_date - 7, '18:00', 2, 'Eva', 'eva@example.se', '0705')$$, '22023', null, 'datum bakåt i tiden avvisas');

select is((select staff_create_booking((select tue from d), '18:00', 2, 'Walk-in', null, null, null,
           '00000000-0000-0000-0000-0000000000d2', 'seated')->>'table_name'), 'D2', 'personal kan placera walk-in vid drop-in-bord');

select is((select get_booking_by_token((select (r->>'cancel_token')::uuid from r1))->>'party_size'), '2', 'bokningen kan läsas med token');
select is((select cancel_booking_by_token((select (r->>'cancel_token')::uuid from r1))), true, 'avbokning med token');
select is((select create_booking((select tue from d), '18:00', 2, 'Fia', 'fia@example.se', '0706')->>'table_name'), 'A2',
          'avbokat bord kan bokas igen');

update bookings set booking_date = current_date - 1 where guest_name = 'Fia';
select is((select cancel_booking_by_token(cancel_token) from bookings where guest_name = 'Fia'), false, 'avbokning efter starttid nekas');

select * from finish();
rollback;
