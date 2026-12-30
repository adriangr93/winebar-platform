-- =============================================================================
-- winebar-platform · 0001_initial_schema.sql
--
-- Grundschema för vinbarens plattform: vinlista, lager, inventering, bord och
-- bokningar. All affärslogik ligger här som SQL-funktioner (RPC) med spärrar i
-- databasen, så att den fungerar likadant oavsett om anropet kommer från
-- Next.js, kassans webhook eller manuellt från Supabase Studio.
--
-- Design: docs/superpowers/specs/2026-12-30-grundschema-design.md
--
-- Avsnitt:
--   1. Tillägg och enums
--   2. Roller, behörighetsfunktioner och inställningar
--   3. Tabeller, index och triggers
--   4. Lager-RPC:er (försäljning, retur, rörelser, inventering)
--   5. Boknings-RPC:er
--   6. Vyer för marginalöversikten
--   7. GDPR-gallring och schemaläggning
--   8. Row Level Security och rättigheter
-- =============================================================================


-- =============================================================================
-- 1. Tillägg och enums
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

create type public.wine_style as enum (
  'red', 'white', 'sparkling', 'orange', 'rose', 'sweet', 'non_alcoholic'
);

-- pos_refund: makulering/retur i kassan som lägger tillbaka lagret.
create type public.movement_type as enum (
  'pos_sale_bottle', 'pos_sale_glass', 'pos_refund',
  'restock', 'spoilage', 'staff_tasting', 'manual_adjustment'
);

create type public.table_zone as enum ('indoor', 'outdoor');

create type public.booking_status as enum (
  'confirmed', 'waitlist', 'seated', 'cancelled', 'no_show'
);

create type public.app_role as enum ('admin', 'staff');


-- =============================================================================
-- 2. Roller, behörighetsfunktioner och inställningar
-- =============================================================================

-- Gemensam trigger som håller updated_at aktuell.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Personal och ägare. En rad per inloggningsbar användare i Supabase Auth.
-- Gäster har inget konto och finns inte här.
create table public.staff_profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  role         public.app_role not null default 'staff',
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger staff_profiles_updated_at
  before update on public.staff_profiles
  for each row execute function public.set_updated_at();

-- true om den inloggade användaren är aktiv personal eller admin.
-- security definer så att RLS-policies kan anropa den utan att loopa.
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.staff_profiles
    where user_id = auth.uid() and is_active
  );
$$;

-- true om den inloggade användaren är aktiv admin (ägare).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.staff_profiles
    where user_id = auth.uid() and is_active and role = 'admin'
  );
$$;

-- true för betrodda serveranrop: kassans webhook (service-nyckeln, JWT-roll
-- service_role) och manuella SQL-körningar i Supabase Studio (inloggad som
-- postgres utan JWT). current_user används inte, eftersom den blir funktionens
-- ägare inne i security definer-funktioner.
create or replace function public.is_service_role()
returns boolean
language sql
stable
as $$
  select coalesce(auth.role() = 'service_role', false)
      or (auth.role() is null and session_user in ('postgres', 'supabase_admin'));
$$;

-- Stoppar anropet om det inte kommer från aktiv personal eller servern.
create or replace function public.require_staff_or_service()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.is_staff() or public.is_service_role()) then
    raise exception 'Behörighet saknas' using errcode = '42501';
  end if;
end;
$$;

-- Inställningar för verksamheten. Exakt en rad (id = 1). Admin ändrar.
create table public.venue_settings (
  id                          int primary key default 1 check (id = 1),
  sitting_minutes             int not null default 120 check (sitting_minutes between 30 and 480),
  opening_time                time not null default '16:00',
  last_booking_time           time not null default '21:30',
  closing_time                time not null default '23:00',
  open_weekdays               int[] not null default '{2,3,4,5,6}',  -- ISO: 1 = måndag … 7 = söndag
  outdoor_season_start        date,
  outdoor_season_end          date,
  max_party_size              int not null default 8 check (max_party_size between 1 and 20),
  booking_horizon_days        int not null default 60 check (booking_horizon_days > 0),
  booking_retention_days      int not null default 90 check (booking_retention_days >= 1),
  low_stock_threshold_bottles int not null default 3 check (low_stock_threshold_bottles >= 0),
  target_margin               numeric(4,3) not null default 0.730 check (target_margin between 0 and 1),
  vat_rate                    numeric(4,3) not null default 0.250 check (vat_rate between 0 and 1),
  timezone                    text not null default 'Europe/Stockholm',
  updated_at                  timestamptz not null default now(),
  check (opening_time <= last_booking_time),
  check (outdoor_season_start is null or outdoor_season_end is null or outdoor_season_start <= outdoor_season_end)
);

insert into public.venue_settings (id) values (1);

create trigger venue_settings_updated_at
  before update on public.venue_settings
  for each row execute function public.set_updated_at();


-- =============================================================================
-- 3. Tabeller, index och triggers
-- =============================================================================

-- ---------- Viner -------------------------------------------------------------
-- Inköpspriset ligger i wine_costs (bara admin), eftersom RLS spärrar rader och
-- inte kolumner. Saldot ändras bara via RPC:erna i avsnitt 4.
create table public.wines (
  id                   uuid primary key default gen_random_uuid(),
  pos_sku              text not null unique,          -- artikelnummer i kassasystemet
  name                 text not null,
  producer             text,
  vintage              int check (vintage is null or vintage between 1900 and 2100),  -- null = NV
  country              text,
  region               text,
  grapes               text[] not null default '{}',
  style                public.wine_style not null,
  tasting_notes        text,
  food_pairings        text,
  bottle_size_cl       numeric(5,1) not null default 75 check (bottle_size_cl > 0),
  bottle_price_inc_vat numeric(10,2) not null check (bottle_price_inc_vat >= 0),
  glass_price_inc_vat  numeric(10,2) check (glass_price_inc_vat is null or glass_price_inc_vat >= 0),
  stock_bottles_sealed int not null default 0 check (stock_bottles_sealed >= 0),
  -- Får bli negativt: kassan har alltid rätt, och en försäljning som redan har
  -- skett registreras även om saldot säger slut. Rättas vid inventering.
  stock_open_cl        numeric(6,1) not null default 0,
  is_active            boolean not null default true,
  is_by_the_glass      boolean not null default false,
  is_sold_out          boolean generated always as (stock_bottles_sealed <= 0 and stock_open_cl < 15) stored,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint wines_glass_price_required check (not is_by_the_glass or glass_price_inc_vat is not null)
);

create index wines_active_style_idx on public.wines (is_active, style);
create index wines_grapes_idx on public.wines using gin (grapes);

create trigger wines_updated_at
  before update on public.wines
  for each row execute function public.set_updated_at();

create table public.wine_costs (
  wine_id               uuid primary key references public.wines (id) on delete cascade,
  purchase_price_ex_vat numeric(10,2) not null check (purchase_price_ex_vat >= 0),
  updated_at            timestamptz not null default now()
);

create trigger wine_costs_updated_at
  before update on public.wine_costs
  for each row execute function public.set_updated_at();

-- ---------- Lagerrörelser -----------------------------------------------------
-- quantity_cl har tecken: negativt = ut ur lagret, positivt = in.
-- Rader ändras och tas aldrig bort. Rättelser görs med manual_adjustment.
create table public.inventory_movements (
  id                 uuid primary key default gen_random_uuid(),
  wine_id            uuid not null references public.wines (id) on delete restrict,
  created_at         timestamptz not null default now(),
  movement_type      public.movement_type not null,
  quantity_cl        numeric(8,1) not null,
  bottles_opened     int not null default 0 check (bottles_opened >= 0),
  unit_price_inc_vat numeric(10,2),
  external_ref       text unique,   -- kassans händelse-ID, ger idempotens
  refers_to          uuid references public.inventory_movements (id),  -- retur → ursprunglig försäljning
  created_by         uuid default auth.uid(),
  note               text
);

create index inventory_movements_wine_idx on public.inventory_movements (wine_id, created_at desc);
create index inventory_movements_type_idx on public.inventory_movements (movement_type, created_at);

-- ---------- Inventering -------------------------------------------------------
create table public.inventory_counts (
  id                    uuid primary key default gen_random_uuid(),
  count_date            date not null,
  wine_id               uuid not null references public.wines (id) on delete restrict,
  expected_bottles      int not null,
  counted_bottles       int not null check (counted_bottles >= 0),
  expected_open_cl      numeric(6,1) not null,
  counted_open_cl       numeric(6,1) not null check (counted_open_cl >= 0),
  variance_value_ex_vat numeric(10,2),   -- null om inköpspris saknas
  counted_by            uuid default auth.uid(),
  created_at            timestamptz not null default now(),
  unique (count_date, wine_id)
);

-- ---------- Kassahändelser som inte kunde matchas ------------------------------
create table public.pos_unmatched_events (
  id           uuid primary key default gen_random_uuid(),
  external_ref text,
  reason       text not null,
  payload      jsonb,
  received_at  timestamptz not null default now()
);

-- ---------- Bord --------------------------------------------------------------
create table public.tables (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  capacity        int not null check (capacity > 0),
  zone            public.table_zone not null,
  is_active       boolean not null default true,
  bookable_online boolean not null default true,   -- false = hålls för drop-in
  sort_order      int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger tables_updated_at
  before update on public.tables
  for each row execute function public.set_updated_at();

-- ---------- Bokningar ---------------------------------------------------------
create table public.bookings (
  id             uuid primary key default gen_random_uuid(),
  booking_date   date not null,
  start_time     time not null,
  end_time       time not null,
  party_size     int not null check (party_size between 1 and 20),
  table_id       uuid references public.tables (id) on delete set null,  -- null = väntelista
  preferred_zone public.table_zone,
  guest_name     text not null,
  guest_email    text,
  guest_phone    text,
  notes          text,
  status         public.booking_status not null default 'confirmed',
  cancel_token   uuid not null default gen_random_uuid() unique,  -- för avbokningslänken
  anonymized_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (end_time > start_time),
  -- Ett bord kan inte ha två aktiva bokningar som överlappar i tid.
  constraint bookings_no_overlap exclude using gist (
    table_id with =,
    tsrange(booking_date + start_time, booking_date + end_time) with &&
  ) where (status in ('confirmed', 'seated') and table_id is not null)
);

create index bookings_date_status_idx on public.bookings (booking_date, status);
create index bookings_email_idx on public.bookings (guest_email);

create trigger bookings_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();


-- =============================================================================
-- 4. Lager-RPC:er
--
-- Princip: kassan har alltid rätt. En försäljning som har skett i kassan
-- registreras alltid, även om saldot säger att vinet är slut. Vinraden låses
-- med "for update" så att samtidiga försäljningar inte krockar, och
-- external_ref (kassans händelse-ID) gör att samma händelse bara räknas en gång.
-- =============================================================================

-- Gemensamt svar: nytt saldo för vinet.
create or replace function public.stock_result(p_wine_id uuid, p_movement_id uuid, p_duplicate boolean)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'movement_id', p_movement_id,
    'wine_id', w.id,
    'stock_bottles_sealed', w.stock_bottles_sealed,
    'stock_open_cl', w.stock_open_cl,
    'is_sold_out', w.is_sold_out,
    'duplicate', p_duplicate)
  from public.wines w where w.id = p_wine_id;
$$;

-- Låser vinraden och returnerar den. Okänt vin ger fel P0002.
create or replace function public.lock_wine(p_wine_id uuid)
returns public.wines
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.wines;
begin
  select * into w from public.wines where id = p_wine_id for update;
  if not found then
    raise exception 'Okänt vin: %', p_wine_id using errcode = 'P0002';
  end if;
  return w;
end;
$$;

-- Glasförsäljning (15 cl glas, 7,5 cl provglas eller annan mängd).
-- Räcker inte öppnad flaska öppnas förseglade flaskor automatiskt.
create or replace function public.record_glass_sale(
  p_wine_id      uuid,
  p_quantity_cl  numeric default 15,
  p_external_ref text default null,
  p_unit_price   numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w        public.wines;
  v_opened int := 0;
  v_id     uuid;
begin
  perform public.require_staff_or_service();
  if p_quantity_cl is null or p_quantity_cl <= 0 then
    raise exception 'Mängden måste vara större än 0 cl' using errcode = '22023';
  end if;

  w := public.lock_wine(p_wine_id);   -- for update

  if p_external_ref is not null then
    select id into v_id from public.inventory_movements where external_ref = p_external_ref;
    if found then
      return public.stock_result(p_wine_id, v_id, true);
    end if;
  end if;

  while w.stock_open_cl < p_quantity_cl and w.stock_bottles_sealed > 0 loop
    w.stock_bottles_sealed := w.stock_bottles_sealed - 1;
    w.stock_open_cl        := w.stock_open_cl + w.bottle_size_cl;
    v_opened               := v_opened + 1;
  end loop;
  w.stock_open_cl := w.stock_open_cl - p_quantity_cl;   -- får bli negativt

  update public.wines
     set stock_bottles_sealed = w.stock_bottles_sealed, stock_open_cl = w.stock_open_cl
   where id = p_wine_id;

  insert into public.inventory_movements
    (wine_id, movement_type, quantity_cl, bottles_opened, unit_price_inc_vat, external_ref)
  values
    (p_wine_id, 'pos_sale_glass', -p_quantity_cl, v_opened, p_unit_price, p_external_ref)
  returning id into v_id;

  return public.stock_result(p_wine_id, v_id, false);
end;
$$;

-- Flaskförsäljning. Saknas förseglade flaskor dras en flaskas volym från
-- öppnat (t.ex. en flaska som stod öppen men såldes hel).
create or replace function public.record_bottle_sale(
  p_wine_id      uuid,
  p_quantity     int default 1,
  p_external_ref text default null,
  p_unit_price   numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w    public.wines;
  v_id uuid;
begin
  perform public.require_staff_or_service();
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Antalet flaskor måste vara större än 0' using errcode = '22023';
  end if;

  w := public.lock_wine(p_wine_id);

  if p_external_ref is not null then
    select id into v_id from public.inventory_movements where external_ref = p_external_ref;
    if found then
      return public.stock_result(p_wine_id, v_id, true);
    end if;
  end if;

  for i in 1..p_quantity loop
    if w.stock_bottles_sealed > 0 then
      w.stock_bottles_sealed := w.stock_bottles_sealed - 1;
    else
      w.stock_open_cl := w.stock_open_cl - w.bottle_size_cl;
    end if;
  end loop;

  update public.wines
     set stock_bottles_sealed = w.stock_bottles_sealed, stock_open_cl = w.stock_open_cl
   where id = p_wine_id;

  insert into public.inventory_movements
    (wine_id, movement_type, quantity_cl, unit_price_inc_vat, external_ref)
  values
    (p_wine_id, 'pos_sale_bottle', -(p_quantity * w.bottle_size_cl), p_unit_price, p_external_ref)
  returning id into v_id;

  return public.stock_result(p_wine_id, v_id, false);
end;
$$;

-- Retur eller makulering i kassan: lägger tillbaka det som den ursprungliga
-- försäljningen drog. p_quantity = antal flaskor (flaskförsäljning) eller cl
-- (glasförsäljning). Utan p_quantity återställs allt som inte redan har
-- returnerats. Det går aldrig att returnera mer än som såldes.
-- Saknas originalet loggas händelsen i pos_unmatched_events.
create or replace function public.record_pos_refund(
  p_original_external_ref text,
  p_external_ref          text,
  p_quantity              numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o           public.inventory_movements;
  w           public.wines;
  v_id        uuid;
  v_remaining numeric;
  v_back_cl   numeric;
begin
  perform public.require_staff_or_service();

  select * into o from public.inventory_movements
   where external_ref = p_original_external_ref
     and movement_type in ('pos_sale_glass', 'pos_sale_bottle');
  if not found then
    insert into public.pos_unmatched_events (external_ref, reason, payload)
    values (p_external_ref, 'refund_original_missing',
            jsonb_build_object('original_external_ref', p_original_external_ref, 'quantity', p_quantity));
    return jsonb_build_object('matched', false, 'duplicate', false);
  end if;

  w := public.lock_wine(o.wine_id);

  if p_external_ref is not null then
    select id into v_id from public.inventory_movements where external_ref = p_external_ref;
    if found then
      return public.stock_result(o.wine_id, v_id, true) || jsonb_build_object('matched', true);
    end if;
  end if;

  -- Kvar att returnera, i cl.
  select -o.quantity_cl - coalesce(sum(m.quantity_cl), 0) into v_remaining
    from public.inventory_movements m
   where m.refers_to = o.id and m.movement_type = 'pos_refund';

  if p_quantity is null then
    v_back_cl := v_remaining;
  elsif p_quantity <= 0 then
    raise exception 'Antalet måste vara större än 0' using errcode = '22023';
  elsif o.movement_type = 'pos_sale_bottle' then
    v_back_cl := least(p_quantity * w.bottle_size_cl, v_remaining);
  else
    v_back_cl := least(p_quantity, v_remaining);
  end if;

  if v_back_cl <= 0 then
    return public.stock_result(o.wine_id, null, true) || jsonb_build_object('matched', true);
  end if;

  if o.movement_type = 'pos_sale_bottle' then
    -- Hela flaskor tillbaka till förseglat lager.
    w.stock_bottles_sealed := w.stock_bottles_sealed + round(v_back_cl / w.bottle_size_cl)::int;
  else
    w.stock_open_cl := w.stock_open_cl + v_back_cl;
  end if;

  update public.wines
     set stock_bottles_sealed = w.stock_bottles_sealed, stock_open_cl = w.stock_open_cl
   where id = o.wine_id;

  insert into public.inventory_movements
    (wine_id, movement_type, quantity_cl, external_ref, refers_to, note)
  values
    (o.wine_id, 'pos_refund', v_back_cl, p_external_ref, o.id, 'Retur av ' || p_original_external_ref)
  returning id into v_id;

  return public.stock_result(o.wine_id, v_id, false) || jsonb_build_object('matched', true);
end;
$$;

-- Manuella rörelser: inleverans, svinn, personalprovning och justering.
-- restock: p_bottles och p_cl läggs till (≥ 0).
-- spoilage / staff_tasting: p_bottles och p_cl dras av (≥ 0).
-- manual_adjustment: p_bottles och p_cl har tecken och läggs till som de är.
create or replace function public.record_stock_movement(
  p_wine_id uuid,
  p_type    public.movement_type,
  p_bottles int default 0,
  p_cl      numeric default 0,
  p_note    text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w      public.wines;
  v_sign int;
  v_id   uuid;
begin
  perform public.require_staff_or_service();
  p_bottles := coalesce(p_bottles, 0);
  p_cl      := coalesce(p_cl, 0);

  if p_type = 'restock' then
    v_sign := 1;
  elsif p_type in ('spoilage', 'staff_tasting') then
    v_sign := -1;
  elsif p_type = 'manual_adjustment' then
    v_sign := 1;
  else
    raise exception 'Typen % registreras via kassan, inte manuellt', p_type using errcode = '22023';
  end if;

  if p_type <> 'manual_adjustment' and (p_bottles < 0 or p_cl < 0) then
    raise exception 'Ange positiva mängder för %', p_type using errcode = '22023';
  end if;
  if p_bottles = 0 and p_cl = 0 then
    raise exception 'Ange antal flaskor eller cl' using errcode = '22023';
  end if;

  w := public.lock_wine(p_wine_id);

  update public.wines
     set stock_bottles_sealed = w.stock_bottles_sealed + v_sign * p_bottles,
         stock_open_cl        = w.stock_open_cl + v_sign * p_cl
   where id = p_wine_id;   -- förseglat lager under 0 stoppas av check-villkoret

  insert into public.inventory_movements (wine_id, movement_type, quantity_cl, note)
  values (p_wine_id, p_type, v_sign * (p_bottles * w.bottle_size_cl + p_cl), p_note)
  returning id into v_id;

  return public.stock_result(p_wine_id, v_id, false);
end;
$$;

-- Månadsinventering. p_rows: [{"wine_id": "...", "counted_bottles": 4, "counted_open_cl": 30}, ...]
-- Sparar förväntat mot räknat, värderar avvikelsen med inköpspriset, sätter
-- saldot till det räknade och loggar en justering per vin med avvikelse.
-- Allt i en transaktion. Räknas samma vin igen samma dag skrivs raden över.
-- Returnerar antal inventerade viner.
create or replace function public.submit_inventory_count(p_count_date date, p_rows jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r          jsonb;
  w          public.wines;
  v_bottles  int;
  v_cl       numeric;
  v_diff_cl  numeric;
  v_cost     numeric;
  v_n        int := 0;
begin
  perform public.require_staff_or_service();
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows måste vara en lista' using errcode = '22023';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    w         := public.lock_wine((r->>'wine_id')::uuid);
    v_bottles := (r->>'counted_bottles')::int;
    v_cl      := coalesce((r->>'counted_open_cl')::numeric, 0);
    if v_bottles is null or v_bottles < 0 or v_cl < 0 then
      raise exception 'Ogiltigt räknat värde för %', w.name using errcode = '22023';
    end if;

    v_diff_cl := (v_bottles - w.stock_bottles_sealed) * w.bottle_size_cl + (v_cl - w.stock_open_cl);
    select purchase_price_ex_vat into v_cost from public.wine_costs where wine_id = w.id;

    insert into public.inventory_counts
      (count_date, wine_id, expected_bottles, counted_bottles, expected_open_cl, counted_open_cl, variance_value_ex_vat)
    values
      (p_count_date, w.id, w.stock_bottles_sealed, v_bottles, w.stock_open_cl, v_cl,
       round(v_diff_cl / w.bottle_size_cl * v_cost, 2))
    on conflict (count_date, wine_id) do update
      set expected_bottles = excluded.expected_bottles,
          counted_bottles = excluded.counted_bottles,
          expected_open_cl = excluded.expected_open_cl,
          counted_open_cl = excluded.counted_open_cl,
          variance_value_ex_vat = excluded.variance_value_ex_vat,
          counted_by = auth.uid(),
          created_at = now();

    update public.wines set stock_bottles_sealed = v_bottles, stock_open_cl = v_cl where id = w.id;

    if v_diff_cl <> 0 then
      insert into public.inventory_movements (wine_id, movement_type, quantity_cl, note)
      values (w.id, 'manual_adjustment', v_diff_cl, 'Inventering ' || p_count_date);
    end if;
    v_n := v_n + 1;
  end loop;

  return v_n;
end;
$$;


-- =============================================================================
-- 5. Boknings-RPC:er
--
-- Gäster läser aldrig tabellen bookings. De bokar via create_booking, som
-- väljer bord åt dem (eller sätter dem på väntelistan), och läser eller avbokar
-- med den hemliga cancel_token som skickas i bekräftelsemejlet.
-- Bokningar serialiseras per dag med ett advisory lock, och exclusion
-- constraint bookings_no_overlap är sista spärren mot dubbelbokning.
-- =============================================================================

-- Väljer det minsta lediga bordet. p_online_only = true för gästbokningar.
-- Önskad zon först, annars inomhus. Uteservering bara under säsong, även för
-- personal (som kan välja ett utebord uttryckligen med p_table_id).
create or replace function public.pick_table(
  p_date           date,
  p_start          time,
  p_end            time,
  p_party_size     int,
  p_preferred_zone public.table_zone,
  p_online_only    boolean
)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.id
  from public.tables t, public.venue_settings s
  where t.is_active
    and t.capacity >= p_party_size
    and (not p_online_only or t.bookable_online)
    and (t.zone = 'indoor'
         or (s.outdoor_season_start is not null and s.outdoor_season_end is not null
             and p_date between s.outdoor_season_start and s.outdoor_season_end))
    and not exists (
      select 1 from public.bookings b
      where b.table_id = t.id
        and b.status in ('confirmed', 'seated')
        and tsrange(b.booking_date + b.start_time, b.booking_date + b.end_time)
            && tsrange(p_date + p_start, p_date + p_end))
  order by (t.zone = coalesce(p_preferred_zone, 'indoor')) desc, t.capacity, t.sort_order, t.name
  limit 1;
$$;

create or replace function public.booking_result(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', b.id,
    'status', b.status,
    'cancel_token', b.cancel_token,
    'booking_date', b.booking_date,
    'start_time', b.start_time,
    'end_time', b.end_time,
    'party_size', b.party_size,
    'table_name', t.name)
  from public.bookings b left join public.tables t on t.id = b.table_id
  where b.id = p_id;
$$;

-- Gästens bokning från /book. Får anropas av anon.
-- Returnerar {id, status, cancel_token, booking_date, start_time, end_time, party_size, table_name}.
-- Next.js skickar bekräftelsemejlet (Resend) med avbokningslänken.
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

  v_table := public.pick_table(p_date, p_start_time, v_end, p_party_size, p_preferred_zone, true);

  insert into public.bookings
    (booking_date, start_time, end_time, party_size, table_id, preferred_zone,
     guest_name, guest_email, guest_phone, notes, status)
  values
    (p_date, p_start_time, v_end, p_party_size, v_table, p_preferred_zone,
     btrim(p_guest_name), lower(btrim(p_guest_email)), btrim(p_guest_phone), nullif(btrim(p_notes), ''),
     case when v_table is null then 'waitlist' else 'confirmed' end::public.booking_status)
  returning id into v_id;

  return public.booking_result(v_id);
end;
$$;

-- Personalens bokning: telefon, stora sällskap, walk-ins och manuell reserv.
-- Följer inte reglerna för veckodag, tider, säsong eller gästantal, men kan
-- aldrig dubbelboka ett bord. Utan p_table_id väljs ett bord bland alla
-- aktiva bord (även drop-in-bord). Finns inget hamnar bokningen på väntelistan.
create or replace function public.staff_create_booking(
  p_date        date,
  p_start_time  time,
  p_party_size  int,
  p_guest_name  text,
  p_guest_email text default null,
  p_guest_phone text default null,
  p_notes       text default null,
  p_table_id    uuid default null,
  p_status      public.booking_status default 'confirmed',
  p_end_time    time default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s       public.venue_settings;
  v_end   time;
  v_table uuid;
  v_id    uuid;
begin
  perform public.require_staff_or_service();
  select * into s from public.venue_settings where id = 1;

  if coalesce(btrim(p_guest_name), '') = '' then
    raise exception 'Namn krävs' using errcode = '22023';
  end if;
  if p_status not in ('confirmed', 'seated', 'waitlist') then
    raise exception 'En ny bokning kan inte ha status %', p_status using errcode = '22023';
  end if;

  v_end := coalesce(p_end_time, least(p_start_time + make_interval(mins => s.sitting_minutes), s.closing_time));
  if v_end <= p_start_time then
    v_end := '23:59:59';
  end if;

  perform pg_advisory_xact_lock(hashtext('booking:' || p_date::text));

  if p_status = 'waitlist' then
    v_table := null;
  elsif p_table_id is not null then
    v_table := p_table_id;
  else
    v_table := public.pick_table(p_date, p_start_time, v_end, p_party_size, null, false);
  end if;

  begin
    insert into public.bookings
      (booking_date, start_time, end_time, party_size, table_id,
       guest_name, guest_email, guest_phone, notes, status)
    values
      (p_date, p_start_time, v_end, p_party_size, v_table,
       btrim(p_guest_name), lower(nullif(btrim(p_guest_email), '')), nullif(btrim(p_guest_phone), ''),
       nullif(btrim(p_notes), ''),
       case when v_table is null then 'waitlist' else p_status end)
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Bordet är redan bokat den tiden' using errcode = '23P01';
  end;

  return public.booking_result(v_id);
end;
$$;

-- Gästens vy av sin bokning via länken i mejlet. Visar ingen persondata.
create or replace function public.get_booking_by_token(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'booking_date', b.booking_date,
    'start_time', b.start_time,
    'party_size', b.party_size,
    'status', b.status)
  from public.bookings b
  where b.cancel_token = p_token and b.anonymized_at is null;
$$;

-- Avbokning via länken i mejlet. Tillåten fram till starttiden.
-- Returnerar true om bokningen avbokades.
create or replace function public.cancel_booking_by_token(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz text;
  v_n  int;
begin
  select timezone into v_tz from public.venue_settings where id = 1;
  update public.bookings
     set status = 'cancelled'
   where cancel_token = p_token
     and status in ('confirmed', 'waitlist')
     and booking_date + start_time > (now() at time zone v_tz);
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;


-- =============================================================================
-- 6. Vyer för marginalöversikten
--
-- security_invoker = true: RLS på underliggande tabeller gäller den som frågar.
-- v_wine_margins bygger på wine_costs och ger därför bara rader för admin.
-- TG = (pris exkl. moms − inköpspris) / pris exkl. moms.
-- Glasets inköpspris = flaskans inköpspris × 15 / flaskstorlek.
-- =============================================================================

create view public.v_wine_margins with (security_invoker = true) as
select
  w.id as wine_id,
  w.pos_sku,
  w.name,
  w.style,
  c.purchase_price_ex_vat,
  round(w.bottle_price_inc_vat / (1 + s.vat_rate), 2) as bottle_price_ex_vat,
  round(w.glass_price_inc_vat / (1 + s.vat_rate), 2) as glass_price_ex_vat,
  (w.bottle_price_inc_vat / (1 + s.vat_rate) - c.purchase_price_ex_vat)
    / nullif(w.bottle_price_inc_vat / (1 + s.vat_rate), 0) as bottle_margin,
  (w.glass_price_inc_vat / (1 + s.vat_rate) - c.purchase_price_ex_vat * 15 / w.bottle_size_cl)
    / nullif(w.glass_price_inc_vat / (1 + s.vat_rate), 0) as glass_margin,
  s.target_margin,
  ((w.bottle_price_inc_vat / (1 + s.vat_rate) - c.purchase_price_ex_vat)
    / nullif(w.bottle_price_inc_vat / (1 + s.vat_rate), 0)) < s.target_margin as bottle_below_target
from public.wines w
join public.wine_costs c on c.wine_id = w.id
cross join public.venue_settings s;

-- Försäljning senaste 30 dagarna per vin (nettovolym efter returer).
create view public.v_sales_last_30d with (security_invoker = true) as
select
  w.id as wine_id,
  w.pos_sku,
  w.name,
  count(*) filter (where m.movement_type = 'pos_sale_glass') as glass_sales,
  coalesce(sum(-m.quantity_cl / w.bottle_size_cl) filter (where m.movement_type = 'pos_sale_bottle'), 0) as bottles_sold,
  coalesce(sum(-m.quantity_cl) filter (where m.movement_type in ('pos_sale_glass', 'pos_sale_bottle', 'pos_refund')), 0) as net_cl_sold,
  coalesce(sum(m.unit_price_inc_vat) filter (where m.movement_type in ('pos_sale_glass', 'pos_sale_bottle')), 0) as revenue_inc_vat
from public.wines w
join public.inventory_movements m on m.wine_id = w.id
where m.created_at >= now() - interval '30 days'
group by w.id, w.pos_sku, w.name;

-- Aktiva viner med lågt saldo (förseglade flaskor under tröskeln).
create view public.v_low_stock with (security_invoker = true) as
select w.id as wine_id, w.pos_sku, w.name, w.stock_bottles_sealed, w.stock_open_cl, w.is_sold_out
from public.wines w
cross join public.venue_settings s
where w.is_active and w.stock_bottles_sealed < s.low_stock_threshold_bottles;

-- Svinn senaste 30 dagarna. Värdet syns bara för admin (kräver wine_costs).
create view public.v_spoilage_30d with (security_invoker = true) as
select
  w.id as wine_id,
  w.pos_sku,
  w.name,
  sum(-m.quantity_cl) as spoiled_cl,
  round(sum(-m.quantity_cl / w.bottle_size_cl * c.purchase_price_ex_vat), 2) as spoiled_value_ex_vat
from public.inventory_movements m
join public.wines w on w.id = m.wine_id
left join public.wine_costs c on c.wine_id = w.id
where m.movement_type = 'spoilage' and m.created_at >= now() - interval '30 days'
group by w.id, w.pos_sku, w.name;


-- =============================================================================
-- 7. GDPR-gallring och schemaläggning
-- =============================================================================

-- Tar bort persondata från bokningar äldre än booking_retention_days.
-- Datum, tid, antal och status sparas för statistik. Returnerar antal rader.
create or replace function public.anonymize_old_bookings()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_days int;
  v_n    int;
begin
  if not (public.is_service_role() or public.is_admin()) then
    raise exception 'Behörighet saknas' using errcode = '42501';
  end if;
  select booking_retention_days into v_days from public.venue_settings where id = 1;
  update public.bookings
     set guest_name = 'Anonymiserad', guest_email = null, guest_phone = null,
         notes = null, anonymized_at = now()
   where anonymized_at is null
     and booking_date < current_date - v_days;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Kör gallringen varje natt kl. 04:00 UTC med pg_cron. I Supabase finns
-- pg_cron i databasen postgres. Saknas tillägget (t.ex. i en testdatabas)
-- hoppas schemaläggningen över med ett meddelande.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('anonymize-old-bookings', '0 4 * * *', 'select public.anonymize_old_bookings()');
    exception when others then
      raise notice 'pg_cron kunde inte schemaläggas (%). Aktivera pg_cron och kör cron.schedule manuellt, se docs/drift.md.', sqlerrm;
    end;
  end if;
end;
$$;


-- =============================================================================
-- 8. Row Level Security och rättigheter
--
-- anon          = gäst utan inloggning (vinlista, bokning)
-- authenticated = inloggad användare. Vad den får styrs av staff_profiles via
--                 is_staff() och is_admin(). En inloggad användare utan profil
--                 har samma rättigheter som anon.
-- service_role  = servern (kassans webhook). Går förbi RLS.
-- Saldon och bokningar ändras av gäster och personal bara via RPC:erna ovan.
-- =============================================================================

alter table public.staff_profiles       enable row level security;
alter table public.venue_settings       enable row level security;
alter table public.wines                enable row level security;
alter table public.wine_costs           enable row level security;
alter table public.inventory_movements  enable row level security;
alter table public.inventory_counts     enable row level security;
alter table public.pos_unmatched_events enable row level security;
alter table public.tables               enable row level security;
alter table public.bookings             enable row level security;

-- staff_profiles: var och en ser sin egen profil, admin hanterar alla.
create policy staff_profiles_select on public.staff_profiles
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy staff_profiles_admin on public.staff_profiles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- venue_settings: alla läser (bokningssidan behöver öppettider), admin ändrar.
create policy venue_settings_select on public.venue_settings
  for select to anon, authenticated using (true);
create policy venue_settings_update on public.venue_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- wines: gäster ser aktiva viner, personal ser alla, bara admin redigerar.
create policy wines_select on public.wines
  for select to anon, authenticated using (is_active or public.is_staff());
create policy wines_admin_insert on public.wines
  for insert to authenticated with check (public.is_admin());
create policy wines_admin_update on public.wines
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy wines_admin_delete on public.wines
  for delete to authenticated using (public.is_admin());

-- wine_costs: bara admin.
create policy wine_costs_admin on public.wine_costs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- inventory_movements: personal läser. Skrivs bara via RPC.
create policy inventory_movements_select on public.inventory_movements
  for select to authenticated using (public.is_staff());

-- inventory_counts: bara admin läser (avvikelsen i kronor avslöjar inköpspris).
create policy inventory_counts_select on public.inventory_counts
  for select to authenticated using (public.is_admin());

-- pos_unmatched_events: admin följer upp.
create policy pos_unmatched_events_select on public.pos_unmatched_events
  for select to authenticated using (public.is_admin());

-- tables: gäster ser aktiva bord, personal ser alla, admin hanterar.
create policy tables_select on public.tables
  for select to anon, authenticated using (is_active or public.is_staff());
create policy tables_admin on public.tables
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- bookings: bara personal läser och ändrar (status, bord). Admin tar bort.
-- Nya bokningar skapas via create_booking / staff_create_booking.
create policy bookings_staff_select on public.bookings
  for select to authenticated using (public.is_staff());
create policy bookings_staff_update on public.bookings
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy bookings_admin_delete on public.bookings
  for delete to authenticated using (public.is_admin());

-- ---------- Rättigheter på funktioner ----------
-- Supabase ger normalt anon och authenticated rätt att köra alla nya
-- funktioner. Här stängs allt först och öppnas sedan funktion för funktion.
revoke execute on all functions in schema public from public, anon, authenticated;

-- Även funktioner som skapas i senare migrationer ska vara stängda tills de
-- öppnas uttryckligen med grant.
-- PUBLIC:s körrätt kommer från de globala standardrättigheterna och kan bara tas
-- bort globalt. Schemat extensions får tillbaka den så att tillägg som
-- aktiveras senare fungerar som vanligt.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema extensions grant execute on functions to public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    execute 'alter default privileges for role supabase_admin in schema public revoke execute on functions from anon, authenticated';
  end if;
exception when insufficient_privilege then
  raise notice 'Kunde inte ändra standardrättigheter för supabase_admin: %', sqlerrm;
end;
$$;

-- Hjälpfunktioner som RLS-policies anropar.
grant execute on function public.is_staff(), public.is_admin(), public.is_service_role()
  to anon, authenticated, service_role;

-- Gästens bokningsflöde.
grant execute on function
  public.create_booking(date, time, int, text, text, text, text, public.table_zone),
  public.get_booking_by_token(uuid),
  public.cancel_booking_by_token(uuid)
  to anon, authenticated, service_role;

-- Personal och server. Behörigheten kontrolleras också inne i varje funktion.
grant execute on function
  public.record_glass_sale(uuid, numeric, text, numeric),
  public.record_bottle_sale(uuid, int, text, numeric),
  public.record_pos_refund(text, text, numeric),
  public.record_stock_movement(uuid, public.movement_type, int, numeric, text),
  public.submit_inventory_count(date, jsonb),
  public.staff_create_booking(date, time, int, text, text, text, text, uuid, public.booking_status, time)
  to authenticated, service_role;

-- Gallringen körs av servern (pg_cron) eller av admin.
grant execute on function public.anonymize_old_bookings() to authenticated, service_role;

-- Interna hjälpfunktioner (stock_result, lock_wine, pick_table, booking_result,
-- require_staff_or_service, set_updated_at) anropas bara inifrån andra
-- funktioner och är inte öppna för anon eller authenticated.
