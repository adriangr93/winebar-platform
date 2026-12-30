-- Bordsbokning: lediga tider för /book, Realtime för personalens vy och
-- väntelista i stället för tekniskt fel vid en bordskrock.

alter table public.venue_settings
  add column slot_minutes int not null default 30 check (slot_minutes between 5 and 120);

-- Lediga tider för ett datum och sällskap. Får anropas av anon.
-- Visar bara om det finns ett bord, aldrig något om andra gäster.
create or replace function public.available_slots(
  p_date       date,
  p_party_size int,
  p_zone       public.table_zone default null
)
returns table (start_time time, available boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s         public.venue_settings;
  v_now     timestamp;
  v_largest int;
  v_t       time;
begin
  select * into s from public.venue_settings where id = 1;
  v_now := now() at time zone s.timezone;

  if p_date is null or p_party_size is null or p_party_size < 1 then
    raise exception 'Datum och antal gäster krävs' using errcode = '22023';
  end if;
  select max(capacity) into v_largest from public.tables where is_active and bookable_online;
  if p_party_size > s.max_party_size or p_party_size > coalesce(v_largest, 0) then
    raise exception 'För sällskap större än % personer, ring oss', least(s.max_party_size, coalesce(v_largest, 0))
      using errcode = '22023';
  end if;

  if not (extract(isodow from p_date)::int = any (s.open_weekdays))
     or p_date < v_now::date
     or p_date > v_now::date + s.booking_horizon_days then
    return;
  end if;

  v_t := s.opening_time;
  while v_t <= s.last_booking_time loop
    if p_date + v_t > v_now then
      start_time := v_t;
      available := public.pick_table(
        p_date, v_t, least(v_t + make_interval(mins => s.sitting_minutes), s.closing_time),
        p_party_size, p_zone, true) is not null;
      return next;
    end if;
    exit when v_t + make_interval(mins => s.slot_minutes) <= v_t;  -- passerar midnatt
    v_t := v_t + make_interval(mins => s.slot_minutes);
  end loop;
end;
$$;

revoke execute on function public.available_slots(date, int, public.table_zone) from public;
grant execute on function public.available_slots(date, int, public.table_zone) to anon, authenticated, service_role;

-- Realtime: personalens bokningsvy uppdateras live. RLS avgör vem som får händelserna.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bookings') then
    alter publication supabase_realtime add table public.bookings;
  end if;
end $$;

-- create_booking: som i 0001, men en bordskrock ger väntelista i stället för fel.
create or replace function public.create_booking(
  p_date           date,
  p_start_time     time,
  p_party_size     int,
  p_guest_name     text,
  p_guest_email    text,
  p_guest_phone    text,
  p_notes          text default null,
  p_preferred_zone public.table_zone default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s          public.venue_settings;
  v_now      timestamp;
  v_end      time;
  v_table    uuid;
  v_largest  int;
  v_id       uuid;
  i          int;
begin
  select * into s from public.venue_settings where id = 1;
  v_now := now() at time zone s.timezone;

  if coalesce(btrim(p_guest_name), '') = '' then
    raise exception 'Namn krävs' using errcode = '22023';
  end if;
  if p_guest_email is null or p_guest_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'En giltig e-postadress krävs' using errcode = '22023';
  end if;
  if coalesce(btrim(p_guest_phone), '') = '' then
    raise exception 'Telefonnummer krävs' using errcode = '22023';
  end if;
  -- Längdgränser: anon-nyckeln är publik, så RPC:n kan anropas direkt.
  if length(p_guest_name) > 100 or length(p_guest_email) > 254 or length(p_guest_phone) > 30
     or length(coalesce(p_notes, '')) > 500 then
    raise exception 'För lång text (namn högst 100, e-post 254, telefon 30, anteckning 500 tecken)'
      using errcode = '22023';
  end if;
  if p_date is null or p_start_time is null or p_party_size is null or p_party_size < 1 then
    raise exception 'Datum, tid och antal gäster krävs' using errcode = '22023';
  end if;
  if not (extract(isodow from p_date)::int = any (s.open_weekdays)) then
    raise exception 'Vi har stängt den dagen' using errcode = '22023';
  end if;
  if p_start_time < s.opening_time or p_start_time > s.last_booking_time then
    raise exception 'Bokningsbara tider är % till %', s.opening_time, s.last_booking_time using errcode = '22023';
  end if;
  if p_date + p_start_time <= v_now then
    raise exception 'Tiden har redan passerat' using errcode = '22023';
  end if;
  if p_date > v_now::date + s.booking_horizon_days then
    raise exception 'Det går att boka högst % dagar fram', s.booking_horizon_days using errcode = '22023';
  end if;

  select max(capacity) into v_largest from public.tables where is_active and bookable_online;
  if p_party_size > s.max_party_size or p_party_size > coalesce(v_largest, 0) then
    raise exception 'För sällskap större än % personer, ring oss', least(s.max_party_size, coalesce(v_largest, 0))
      using errcode = '22023';
  end if;

  -- Sittningen slutar senast vid stängning.
  v_end := least(p_start_time + make_interval(mins => s.sitting_minutes), s.closing_time);

  perform pg_advisory_xact_lock(hashtext('booking:' || p_date::text));

  -- Skydd mot massbokning: högst två aktiva bokningar per e-post eller telefon och dag.
  if (select count(*) from public.bookings b
       where b.booking_date = p_date
         and b.status in ('confirmed', 'waitlist')
         and (b.guest_email = lower(btrim(p_guest_email)) or b.guest_phone = btrim(p_guest_phone))) >= 2 then
    raise exception 'Du har redan två bokningar den dagen. Ring oss om du vill boka fler.' using errcode = '22023';
  end if;
  -- Högst fyra kommande bokningar per e-post eller telefon, så att ingen kan fylla borden
  -- veckor framåt eller använda formuläret för att skicka mängder av mejl till någon.
  if (select count(*) from public.bookings b
       where b.booking_date >= v_now::date
         and b.status in ('confirmed', 'waitlist')
         and (b.guest_email = lower(btrim(p_guest_email)) or b.guest_phone = btrim(p_guest_phone))) >= 4 then
    raise exception 'Du har redan fyra kommande bokningar. Ring oss om du vill boka fler.' using errcode = '22023';
  end if;

  v_table := public.pick_table(p_date, p_start_time, v_end, p_party_size, p_preferred_zone, true);

  -- Personalens bordsbyten tar inte bokningslåset. Krockar det ändå blir det väntelista.
  for i in 1..2 loop
    begin
      insert into public.bookings
        (booking_date, start_time, end_time, party_size, table_id, preferred_zone,
         guest_name, guest_email, guest_phone, notes, status)
      values
        (p_date, p_start_time, v_end, p_party_size, v_table, p_preferred_zone,
         btrim(p_guest_name), lower(btrim(p_guest_email)), btrim(p_guest_phone), nullif(btrim(p_notes), ''),
         case when v_table is null then 'waitlist' else 'confirmed' end::public.booking_status)
      returning id into v_id;
      exit;
    exception when exclusion_violation then
      v_table := null;
    end;
  end loop;

  return public.booking_result(v_id);
end;
$$;

-- Gästens bokning går via servern (server action med servernyckeln), där spamskyddet finns.
-- Den publika anon-nyckeln får inte längre anropa create_booking direkt.
revoke execute on function public.create_booking(date, time, int, text, text, text, text, public.table_zone)
  from public, anon, authenticated;
grant execute on function public.create_booking(date, time, int, text, text, text, text, public.table_zone)
  to service_role;

-- Sittningen måste sluta samma dag: stängning efter midnatt stöds inte.
alter table public.venue_settings
  add constraint venue_settings_closing_after_last_booking check (closing_time > last_booking_time);

-- Personalen får bara ändra status och bord direkt. Allt annat går via RPC:erna.
revoke update on public.bookings from authenticated;
grant update (status, table_id) on public.bookings to authenticated;
