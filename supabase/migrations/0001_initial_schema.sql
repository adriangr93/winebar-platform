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

-- true för kassans webhook och andra serveranrop med service-nyckeln.
create or replace function public.is_service_role()
returns boolean
language sql
stable
as $$
  select coalesce(auth.role(), '') = 'service_role' or current_user in ('service_role', 'postgres');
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
