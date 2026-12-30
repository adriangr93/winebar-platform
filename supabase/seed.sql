-- Exempeldata för lokal utveckling (körs av `supabase db reset`).
-- Bord: 33 platser inne och 20 ute. Bar (3) och B6 (2) hålls för drop-in.

insert into public.tables (name, capacity, zone, bookable_online, sort_order) values
  ('B1', 2, 'indoor', true,  1),
  ('B2', 2, 'indoor', true,  2),
  ('B3', 2, 'indoor', true,  3),
  ('B4', 2, 'indoor', true,  4),
  ('B5', 2, 'indoor', true,  5),
  ('B6', 2, 'indoor', false, 6),
  ('B7', 4, 'indoor', true,  7),
  ('B8', 4, 'indoor', true,  8),
  ('B9', 4, 'indoor', true,  9),
  ('B10', 6, 'indoor', true, 10),
  ('Bar', 3, 'indoor', false, 11),
  ('U1', 2, 'outdoor', true, 21),
  ('U2', 2, 'outdoor', true, 22),
  ('U3', 2, 'outdoor', true, 23),
  ('U4', 2, 'outdoor', true, 24),
  ('U5', 2, 'outdoor', true, 25),
  ('U6', 2, 'outdoor', true, 26),
  ('U7', 4, 'outdoor', true, 27),
  ('U8', 4, 'outdoor', true, 28);

-- Uteserveringens säsong (exempel).
update public.venue_settings
   set outdoor_season_start = make_date(extract(year from current_date)::int, 5, 1),
       outdoor_season_end   = make_date(extract(year from current_date)::int, 9, 15)
 where id = 1;

-- Exempelviner (påhittade producenter).
with w as (
  insert into public.wines
    (pos_sku, name, producer, vintage, country, region, grapes, style, tasting_notes, food_pairings,
     bottle_price_inc_vat, glass_price_inc_vat, is_by_the_glass, stock_bottles_sealed, stock_open_cl)
  values
    ('V001', 'Cava Brut Nature', 'Exempel Cellers', null, 'Spanien', 'Penedès', '{Xarel·lo,Macabeo,Parellada}', 'sparkling',
     'Torr, citrus och rostat bröd.', 'Ostron, friterat', 550, 125, true, 12, 0),
    ('V002', 'Grüner Veltliner', 'Weingut Exempel', 2024, 'Österrike', 'Kamptal', '{Grüner Veltliner}', 'white',
     'Vitpeppar, gröna äpplen, frisk syra.', 'Sparris, schnitzel', 520, 120, true, 10, 45),
    ('V003', 'Skalmacererat Pinot Grigio', 'Azienda Esempio', 2023, 'Italien', 'Friuli', '{Pinot Grigio}', 'orange',
     'Aprikos, te, lätt garvsyra.', 'Charkuterier', 590, 135, true, 6, 0),
    ('V004', 'Beaujolais Villages', 'Domaine Exemple', 2024, 'Frankrike', 'Beaujolais', '{Gamay}', 'red',
     'Röda bär, saftig, lätt kyld.', 'Pâté, kyckling', 540, 125, true, 2, 30),
    ('V005', 'Alkoholfri Riesling', 'Exempel Sekt', null, 'Tyskland', 'Rheinhessen', '{Riesling}', 'non_alcoholic',
     'Lime och persika.', 'Asiatiskt', 320, 75, true, 8, 0)
  returning id, pos_sku
)
insert into public.wine_costs (wine_id, purchase_price_ex_vat)
select id, case pos_sku when 'V001' then 110 when 'V002' then 105 when 'V003' then 130
                        when 'V004' then 95 else 55 end
from w;

-- Smakprofil (1–5) för guiden.
update public.wines w set body = v.body, sweetness = v.sweet, acidity = v.acid
from (values ('V001', 2, 1, 5), ('V002', 2, 1, 4), ('V003', 3, 1, 3), ('V004', 2, 1, 3), ('V005', 2, 3, 4))
  as v(sku, body, sweet, acid)
where w.pos_sku = v.sku;

-- Testanvändare för lokal utveckling och E2E. ENDAST lokalt: seed.sql körs aldrig mot produktion.
-- admin@vinbar.test / admin-lokal-123 (admin), personal@vinbar.test / personal-lokal-123 (staff)
do $$
declare
  u record;
begin
  for u in select * from (values
      ('00000000-0000-4000-8000-0000000000a1'::uuid, 'admin@vinbar.test', 'admin-lokal-123', 'Admin', 'admin'::public.app_role),
      ('00000000-0000-4000-8000-0000000000b2'::uuid, 'personal@vinbar.test', 'personal-lokal-123', 'Personal', 'staff'::public.app_role)
    ) as t(id, email, pw, name, role)
  loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
            extensions.crypt(u.pw, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email),
            'email', now(), now(), now());
    insert into public.staff_profiles (user_id, display_name, role) values (u.id, u.name, u.role);
  end loop;
end $$;
