-- =============================================================================
-- 0005: Marginalöversikten (/admin/dashboard)
--
-- Design: docs/superpowers/specs/2026-12-31-marginaloversikt-design.md
--
-- 1. movement_costs: inköpspris per cl när rörelsen skapades, så att gamla
--    perioder inte räknas om när ett inköpspris ändras. Egen tabell med RLS bara
--    för admin, eftersom personalen läser inventory_movements.
-- 2. v_margin_lines: intäkt, varukostnad och förlust per rörelse.
-- 3. v_price_targets: prislistan mot målet, med pris som krävs för målet.
-- 4. margin_overview(p_from, p_to): allt som sidan visar, i ett anrop.
--
-- unit_price_inc_vat på en försäljning är pris per enhet inklusive moms:
-- ett glas är en enhet, en flaskförsäljning har lika många enheter som flaskor.
-- =============================================================================

-- ---------- 1. Inköpspris per rörelse ----------------------------------------
create table public.movement_costs (
  movement_id        uuid primary key references public.inventory_movements (id) on delete cascade,
  cost_per_cl_ex_vat numeric(12,6) not null check (cost_per_cl_ex_vat >= 0)
);

alter table public.movement_costs enable row level security;
create policy movement_costs_admin on public.movement_costs
  for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.movement_costs from anon, authenticated;

-- Sparar vinets inköpspris per cl på varje ny rörelse. Saknas inköpspris
-- sparas ingen rad (marginalen räknar då vinet som "saknar inköpspris").
create or replace function public.save_movement_cost()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.movement_costs (movement_id, cost_per_cl_ex_vat)
  select new.id, c.purchase_price_ex_vat / w.bottle_size_cl
    from public.wine_costs c
    join public.wines w on w.id = c.wine_id
   where c.wine_id = new.wine_id;
  return new;
end;
$$;

create trigger inventory_movements_save_cost
  after insert on public.inventory_movements
  for each row execute function public.save_movement_cost();

-- Befintliga rörelser får dagens inköpspris (bättre än inget).
insert into public.movement_costs (movement_id, cost_per_cl_ex_vat)
select m.id, c.purchase_price_ex_vat / w.bottle_size_cl
  from public.inventory_movements m
  join public.wines w on w.id = m.wine_id
  join public.wine_costs c on c.wine_id = m.wine_id
on conflict do nothing;


-- ---------- 2. Intäkt och kostnad per rörelse ---------------------------------
-- revenue_ex_vat: försäljning positiv, retur negativ (ursprungets intäkt ×
-- återlämnad andel). Försäljning utan pris räknas med vinets listpris.
-- cogs_ex_vat: varukostnad för sålt (retur negativ, med ursprungets inköpspris).
-- loss_cost_ex_vat: svinn och personalprovning. Null när inköpspris saknas.
create view public.v_margin_lines with (security_invoker = true) as
with base as (
  select
    m.id, m.wine_id, m.created_at, m.movement_type, m.quantity_cl, m.refers_to, m.unit_price_inc_vat,
    w.bottle_size_cl, w.bottle_price_inc_vat, w.glass_price_inc_vat,
    mc.cost_per_cl_ex_vat,
    coalesce(
      m.unit_price_inc_vat * case m.movement_type when 'pos_sale_glass' then 1 else -m.quantity_cl / w.bottle_size_cl end,
      case when m.movement_type = 'pos_sale_glass' and w.glass_price_inc_vat is not null
           then w.glass_price_inc_vat * -m.quantity_cl / 15
           else w.bottle_price_inc_vat * -m.quantity_cl / w.bottle_size_cl end
    ) as sale_inc_vat
  from public.inventory_movements m
  join public.wines w on w.id = m.wine_id
  left join public.movement_costs mc on mc.movement_id = m.id
)
select
  b.id as movement_id,
  b.wine_id,
  b.created_at,
  (b.created_at at time zone s.timezone)::date as local_date,
  b.movement_type,
  -- Försäljningstyp: för en retur ursprungets typ (glas eller flaska).
  case when b.movement_type = 'pos_refund' then o.movement_type else b.movement_type end as sale_type,
  -b.quantity_cl as cl_out,
  case
    when b.movement_type in ('pos_sale_glass', 'pos_sale_bottle') then b.sale_inc_vat / (1 + s.vat_rate)
    when b.movement_type = 'pos_refund' then -o.sale_inc_vat / (1 + s.vat_rate) * b.quantity_cl / nullif(-o.quantity_cl, 0)
    else 0
  end as revenue_ex_vat,
  case
    when b.movement_type in ('pos_sale_glass', 'pos_sale_bottle') then -b.quantity_cl * b.cost_per_cl_ex_vat
    when b.movement_type = 'pos_refund' then -b.quantity_cl * coalesce(o.cost_per_cl_ex_vat, b.cost_per_cl_ex_vat)
    else 0
  end as cogs_ex_vat,
  case
    when b.movement_type in ('spoilage', 'staff_tasting') then -b.quantity_cl * b.cost_per_cl_ex_vat
    else 0
  end as loss_cost_ex_vat,
  (b.movement_type in ('pos_sale_glass', 'pos_sale_bottle') and b.unit_price_inc_vat is null) as is_unpriced
from base b
cross join public.venue_settings s
left join base o on o.id = b.refers_to
where b.movement_type in ('pos_sale_glass', 'pos_sale_bottle', 'pos_refund', 'spoilage', 'staff_tasting');


-- ---------- 3. Prislistan mot målet ------------------------------------------
-- Pris som krävs för målet: inköp / (1 − mål) × (1 + moms), avrundat uppåt till
-- hel tia (flaska) och hel femma (glas). Glas räknas på 15 cl.
create view public.v_price_targets with (security_invoker = true) as
select
  w.id as wine_id,
  w.pos_sku,
  w.name,
  w.producer,
  w.style,
  w.is_active,
  w.is_by_the_glass,
  c.purchase_price_ex_vat,
  w.bottle_price_inc_vat,
  w.glass_price_inc_vat,
  (w.bottle_price_inc_vat / (1 + s.vat_rate) - c.purchase_price_ex_vat)
    / nullif(w.bottle_price_inc_vat / (1 + s.vat_rate), 0) as bottle_margin,
  (w.glass_price_inc_vat / (1 + s.vat_rate) - c.purchase_price_ex_vat * 15 / w.bottle_size_cl)
    / nullif(w.glass_price_inc_vat / (1 + s.vat_rate), 0) as glass_margin,
  s.target_margin,
  ceil(round(c.purchase_price_ex_vat / (1 - s.target_margin) * (1 + s.vat_rate), 6) / 10) * 10 as bottle_price_for_target,
  ceil(round(c.purchase_price_ex_vat * 15 / w.bottle_size_cl / (1 - s.target_margin) * (1 + s.vat_rate), 6) / 5) * 5 as glass_price_for_target
from public.wines w
left join public.wine_costs c on c.wine_id = w.id
cross join public.venue_settings s;


-- ---------- 4. margin_overview ------------------------------------------------
-- Summering för en period (datum i verksamhetens tidszon, båda inklusive).
create or replace function public.margin_summary(p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with l as (
    select
      coalesce(sum(revenue_ex_vat), 0) as revenue,
      coalesce(sum(cogs_ex_vat), 0) as cogs,
      coalesce(sum(loss_cost_ex_vat) filter (where movement_type = 'spoilage'), 0) as spoilage,
      coalesce(sum(loss_cost_ex_vat) filter (where movement_type = 'staff_tasting'), 0) as tasting,
      count(*) filter (where is_unpriced) as unpriced,
      count(*) filter (where movement_type in ('pos_sale_glass', 'pos_sale_bottle')) as sales
    from public.v_margin_lines
    where local_date between p_from and p_to
  ), c as (
    select coalesce(sum(variance_value_ex_vat), 0) as variance
    from public.inventory_counts
    where count_date between p_from and p_to
  )
  select jsonb_build_object(
    'revenue_ex_vat', round(l.revenue, 2),
    'cogs_ex_vat', round(l.cogs, 2),
    'theoretical_profit', round(l.revenue - l.cogs, 2),
    'spoilage_cost', round(l.spoilage, 2),
    'tasting_cost', round(l.tasting, 2),
    'count_variance', round(c.variance, 2),
    'actual_profit', round(l.revenue - l.cogs - l.spoilage - l.tasting + c.variance, 2),
    'theoretical_margin', round((l.revenue - l.cogs) / nullif(l.revenue, 0), 4),
    'actual_margin', round((l.revenue - l.cogs - l.spoilage - l.tasting + c.variance) / nullif(l.revenue, 0), 4),
    'unpriced_sales', l.unpriced,
    'sales_count', l.sales
  )
  from l, c;
$$;

create or replace function public.margin_overview(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s          public.venue_settings;
  v_days     int;
  v_today    date;
  v_week0    date;
  v_result   jsonb;
begin
  if not public.is_admin() then
    raise exception 'Behörighet saknas' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Ogiltig period' using errcode = '22023';
  end if;
  if p_to - p_from > 366 then
    raise exception 'Perioden får vara högst ett år' using errcode = '22023';
  end if;

  select * into s from public.venue_settings where id = 1;
  v_days  := p_to - p_from + 1;
  v_today := (now() at time zone s.timezone)::date;
  v_week0 := date_trunc('week', p_to)::date - 77;   -- 12 veckor till och med p_to

  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'target_margin', s.target_margin,
    'current', public.margin_summary(p_from, p_to),
    'previous', public.margin_summary(p_from - v_days, p_from - 1),
    'wines_missing_cost', (
      select count(*) from public.wines w
       where w.is_active and not exists (select 1 from public.wine_costs c where c.wine_id = w.id)),

    -- Störst förlust först: svinn, provning och inventeringsavvikelse per vin.
    'variance_by_wine', coalesce((
      select jsonb_agg(x order by x.total desc, x.name) from (
        select w.id as wine_id, w.name,
               round(coalesce(l.spoilage, 0), 2) as spoilage_cost,
               round(coalesce(l.tasting, 0), 2) as tasting_cost,
               round(coalesce(c.variance, 0), 2) as count_variance,
               round(coalesce(l.spoilage, 0) + coalesce(l.tasting, 0) - coalesce(c.variance, 0), 2) as total
          from public.wines w
          left join (
            select wine_id,
                   sum(loss_cost_ex_vat) filter (where movement_type = 'spoilage') as spoilage,
                   sum(loss_cost_ex_vat) filter (where movement_type = 'staff_tasting') as tasting
              from public.v_margin_lines
             where local_date between p_from and p_to
             group by wine_id) l on l.wine_id = w.id
          left join (
            select wine_id, sum(variance_value_ex_vat) as variance
              from public.inventory_counts
             where count_date between p_from and p_to
             group by wine_id) c on c.wine_id = w.id
         where coalesce(l.spoilage, 0) + coalesce(l.tasting, 0) - coalesce(c.variance, 0) > 0
      ) x), '[]'::jsonb),

    -- Sortimentet: aktiva viner och viner som sålts i perioden.
    'assortment', coalesce((
      select jsonb_agg(a order by a.profit desc nulls last, a.name) from (
        select
          w.id as wine_id, w.name, w.style, w.is_active,
          coalesce(p.glasses, 0) as glasses_sold,
          round(coalesce(p.bottles, 0), 1) as bottles_sold,
          round(coalesce(p.cl, 0), 1) as cl_sold,
          round(coalesce(p.revenue, 0), 2) as revenue_ex_vat,
          round(coalesce(p.revenue, 0) - coalesce(p.cogs, 0), 2) as profit,
          round((coalesce(p.revenue, 0) - coalesce(p.cogs, 0)) / nullif(p.revenue, 0), 4) as margin,
          round((w.stock_bottles_sealed * w.bottle_size_cl + greatest(w.stock_open_cl, 0))
                * c.purchase_price_ex_vat / w.bottle_size_cl, 2) as stock_value,
          v_today - ls.last_sale as days_since_sale,
          coalesce(p.cl, 0) > 0 and p.cl_rank <= 5 as is_bestseller,
          coalesce((w.stock_bottles_sealed * w.bottle_size_cl + greatest(w.stock_open_cl, 0))
                   * c.purchase_price_ex_vat / w.bottle_size_cl >= 1000, false)
            and (ls.last_sale is null or ls.last_sale < v_today - 60)
            and w.created_at < now() - interval '60 days' as ties_up_capital
        from public.wines w
        left join public.wine_costs c on c.wine_id = w.id
        left join (
          select wine_id,
                 count(*) filter (where movement_type = 'pos_sale_glass') as glasses,
                 sum(cl_out / wv.bottle_size_cl) filter (where sale_type = 'pos_sale_bottle') as bottles,
                 sum(cl_out) filter (where movement_type in ('pos_sale_glass', 'pos_sale_bottle', 'pos_refund')) as cl,
                 sum(revenue_ex_vat) as revenue,
                 sum(cogs_ex_vat) as cogs,
                 rank() over (order by sum(cl_out) filter (where movement_type in ('pos_sale_glass', 'pos_sale_bottle', 'pos_refund')) desc nulls last) as cl_rank
            from public.v_margin_lines
            join public.wines wv on wv.id = wine_id
           where local_date between p_from and p_to
             and movement_type in ('pos_sale_glass', 'pos_sale_bottle', 'pos_refund')
           group by wine_id) p on p.wine_id = w.id
        left join (
          select wine_id, max(local_date) as last_sale
            from public.v_margin_lines
           where movement_type in ('pos_sale_glass', 'pos_sale_bottle')
           group by wine_id) ls on ls.wine_id = w.id
        where w.is_active or p.wine_id is not null
      ) a), '[]'::jsonb),

    -- Veckotrend: 12 veckor (måndag–söndag). Veckor utan intäkt har null som TG.
    'weekly', (
      select jsonb_agg(jsonb_build_object(
               'week_start', g.week_start,
               'revenue_ex_vat', round(coalesce(l.revenue, 0), 2),
               'theoretical_margin', round((l.revenue - l.cogs) / nullif(l.revenue, 0), 4),
               'actual_margin', round((l.revenue - l.cogs - l.loss + coalesce(c.variance, 0)) / nullif(l.revenue, 0), 4)
             ) order by g.week_start)
        from (select generate_series(v_week0, date_trunc('week', p_to)::date, interval '7 days')::date as week_start) g
        left join (
          select date_trunc('week', local_date)::date as week_start,
                 sum(revenue_ex_vat) as revenue, sum(cogs_ex_vat) as cogs, sum(loss_cost_ex_vat) as loss
            from public.v_margin_lines
           where local_date between v_week0 and date_trunc('week', p_to)::date + 6
           group by 1) l on l.week_start = g.week_start
        left join (
          select date_trunc('week', count_date)::date as week_start, sum(variance_value_ex_vat) as variance
            from public.inventory_counts
           where count_date between v_week0 and date_trunc('week', p_to)::date + 6
           group by 1) c on c.week_start = g.week_start)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.margin_overview(date, date) to authenticated;


-- ---------- Realtime ----------------------------------------------------------
-- Sidan laddas om när en ny lagerrörelse kommer in. RLS gäller även Realtime.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inventory_movements') then
    alter publication supabase_realtime add table public.inventory_movements;
  end if;
end;
$$;
