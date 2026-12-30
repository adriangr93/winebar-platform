-- Uppgift 5: RLS, rättigheter, vyer och GDPR-gallring
begin;
set search_path = public, extensions;
select plan(26);

-- Användare: staff, admin och inaktiverad staff
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111','staff@bar.se'),
  ('22222222-2222-2222-2222-222222222222','admin@bar.se'),
  ('33333333-3333-3333-3333-333333333333','gammal@bar.se');
insert into staff_profiles (user_id, display_name, role, is_active) values
  ('11111111-1111-1111-1111-111111111111','Sara','staff',true),
  ('22222222-2222-2222-2222-222222222222','Adrian','admin',true),
  ('33333333-3333-3333-3333-333333333333','Gammal','staff',false);

insert into wines (id, pos_sku, name, style, bottle_price_inc_vat, glass_price_inc_vat, is_by_the_glass, stock_bottles_sealed, is_active) values
  ('00000000-0000-0000-0000-000000000011','R1','Aktivt','red',500,125,true,6,true),
  ('00000000-0000-0000-0000-000000000012','R2','Inaktivt','red',500,null,false,6,false);
insert into wine_costs values ('00000000-0000-0000-0000-000000000011', 100, now());
insert into tables (id, name, capacity, zone) values ('00000000-0000-0000-0000-0000000000e1','E1',4,'indoor');
insert into bookings (id, booking_date, start_time, end_time, party_size, table_id, guest_name, guest_email, guest_phone, notes) values
  ('00000000-0000-0000-0000-0000000000f1', current_date + 7, '18:00','20:00',2,'00000000-0000-0000-0000-0000000000e1','Gäst','g@x.se','070','nötallergi'),
  ('00000000-0000-0000-0000-0000000000f2', current_date - 91, '18:00','20:00',2,null,'Gammal gäst','old@x.se','071','x'),
  ('00000000-0000-0000-0000-0000000000f3', current_date - 89, '18:00','20:00',2,null,'Nyare gäst','new@x.se','072','y');

-- ---------- anon ----------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from wines), 1, 'anon ser bara aktiva viner');
select is((select count(*)::int from bookings), 0, 'anon ser inga bokningar');
select is((select count(*)::int from wine_costs), 0, 'anon ser inga inköpspriser');
select throws_ok($$select record_glass_sale('00000000-0000-0000-0000-000000000011')$$, '42501', null, 'anon kan inte registrera försäljning');
select throws_ok($$select staff_create_booking(current_date, '18:00', 2, 'x')$$, '42501', null, 'anon kan inte använda personalens bokning');
select throws_ok($$insert into bookings (booking_date, start_time, end_time, party_size, guest_name) values (current_date+7,'18:00','20:00',2,'x')$$,
                 '42501', null, 'anon kan inte skriva direkt i bookings');
select throws_ok($$select anonymize_old_bookings()$$, '42501', null, 'anon kan inte köra gallringen');
update wines set stock_bottles_sealed = 0;
select ok(has_function_privilege('anon', 'create_booking(date,time,int,text,text,text,text,table_zone)', 'execute'), 'anon får anropa create_booking');
select ok(has_function_privilege('anon', 'cancel_booking_by_token(uuid)', 'execute'), 'anon får avboka med token');
reset role;
select is((select stock_bottles_sealed from wines where pos_sku='R1'), 6, 'anon kunde inte ändra saldot');

-- ---------- staff ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is((select count(*)::int from bookings), 3, 'staff ser bokningar');
update bookings set status = 'seated' where id = '00000000-0000-0000-0000-0000000000f1';
select is((select status::text from bookings where id = '00000000-0000-0000-0000-0000000000f1'), 'seated', 'staff kan ändra bordsstatus');
select is((select count(*)::int from wine_costs), 0, 'staff ser inga inköpspriser');
select is((select count(*)::int from v_wine_margins), 0, 'staff ser inga marginaler');
select is((select count(*)::int from inventory_counts), 0, 'staff ser inte inventeringens kronvärden');
select lives_ok($$select record_glass_sale('00000000-0000-0000-0000-000000000011')$$, 'staff kan registrera glas manuellt');
select is((select count(*)::int from staff_profiles), 1, 'staff ser bara sin egen profil');
update wines set bottle_price_inc_vat = 1;
reset role;
select is((select bottle_price_inc_vat from wines where pos_sku='R1'), 500.00::numeric(10,2), 'staff kan inte ändra priser');

-- ---------- inaktiverad staff ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select is((select count(*)::int from bookings), 0, 'inaktiverad personal ser inga bokningar');
select throws_ok($$select record_glass_sale('00000000-0000-0000-0000-000000000011')$$, '42501', null, 'inaktiverad personal kan inte registrera');
reset role;

-- ---------- admin ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is((select count(*)::int from wine_costs), 1, 'admin ser inköpspriser');
select is((select round(bottle_margin, 3) from v_wine_margins where pos_sku = 'R1'), 0.750, 'TG flaska = (400 - 100) / 400');
select is((select round(glass_margin, 3) from v_wine_margins where pos_sku = 'R1'), 0.800, 'TG glas = (100 - 20) / 100');
update wines set bottle_price_inc_vat = 550 where pos_sku = 'R1';
select is((select bottle_price_inc_vat from wines where pos_sku='R1'), 550.00::numeric(10,2), 'admin kan ändra priser');
reset role;

-- ---------- GDPR ----------
select set_config('request.jwt.claims', '', true);
select is(anonymize_old_bookings(), 1, 'en bokning äldre än 90 dagar anonymiseras');
select results_eq(
  $$select guest_name, guest_email, guest_phone, notes from bookings where id in
    ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000f3') order by booking_date$$,
  $$values ('Anonymiserad'::text, null::text, null::text, null::text), ('Nyare gäst', 'new@x.se', '072', 'y')$$,
  'persondata tas bort efter 90 dagar men inte efter 89');

select * from finish();
rollback;
