-- Bokning: lediga tider (available_slots) och Realtime
begin;
set search_path = public, extensions;
select plan(11);

create temp table d as
  select (current_date + (((2 - extract(isodow from current_date)::int + 7) % 7) + 7))::date as tue;
grant select on d to anon;

insert into tables (id, name, capacity, zone, bookable_online, sort_order) values
  ('00000000-0000-0000-0000-0000000000a2','A2',2,'indoor',true,1),
  ('00000000-0000-0000-0000-0000000000b4','B4',4,'indoor',true,2),
  ('00000000-0000-0000-0000-0000000000d2','D2',2,'indoor',false,3);

select is((select count(*)::int from available_slots((select tue from d), 2, null)), 12,
          '30-minuterssteg från 16:00 till 21:30 ger 12 tider');
select is((select min(start_time) from available_slots((select tue from d), 2, null)), '16:00'::time, 'första tiden är öppningen');
select is((select max(start_time) from available_slots((select tue from d), 2, null)), '21:30'::time, 'sista tiden är sista bokning');
select is((select bool_and(available) from available_slots((select tue from d), 2, null)), true, 'tomt kväll: allt ledigt');

-- Ta båda onlinebokningsbara borden 18:00–20:00. Drop-in-bordet D2 räknas inte.
select create_booking((select tue from d), '18:00', 2, 'Anna', 'anna@example.se', '0701');
select create_booking((select tue from d), '18:00', 2, 'Bo', 'bo@example.se', '0702');
select is((select available from available_slots((select tue from d), 2, null) where start_time = '18:00'), false,
          '18:00 är fullt när alla onlinebord är tagna');
select is((select available from available_slots((select tue from d), 2, null) where start_time = '16:30'), false,
          '16:30 är fullt eftersom sittningen skulle krocka med 18:00');
select is((select available from available_slots((select tue from d), 2, null) where start_time = '20:00'), true,
          '20:00 är ledigt igen');

select is((select count(*)::int from available_slots((select tue from d) - 1, 2, null)), 0, 'måndag (stängt) ger inga tider');
select throws_ok($$select * from available_slots((select tue from d), 9, null)$$, '22023', null, 'för stort sällskap ger fel');

set local role anon;
select lives_ok($$select * from available_slots((select tue from d), 2, null)$$, 'anon får se lediga tider');
reset role;

select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bookings'),
          'bokningar skickas via Realtime');

select * from finish();
rollback;
