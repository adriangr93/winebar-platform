-- =============================================================================
-- winebar-platform · 0002_wine_taste_profile.sql
--
-- Smakprofil för vinlistans staplar och guide, och import av viner från
-- kalkylark. Design: docs/superpowers/specs/2026-12-30-vinlista-vinregister-design.md
-- =============================================================================

-- 1–5, null = ingen profil ifylld (vinet visas då utan staplar och ingår inte i guiden).
alter table public.wines
  add column body      smallint check (body between 1 and 5),
  add column sweetness smallint check (sweetness between 1 and 5),
  add column acidity   smallint check (acidity between 1 and 5);

-- Import från vinregistret. p_rows är en lista med objekt:
--   pos_sku (krävs), name, producer, vintage, country, region, grapes (lista),
--   style, tasting_notes, food_pairings, bottle_size_cl, bottle_price_inc_vat,
--   glass_price_inc_vat, is_active, is_by_the_glass, body, sweetness, acidity,
--   purchase_price_ex_vat, add_bottles
-- Finns pos_sku uppdateras bara fält som har ett värde (null = orört).
-- Annars skapas vinet (name, style och bottle_price_inc_vat krävs då).
-- purchase_price_ex_vat skapar eller uppdaterar wine_costs.
-- add_bottles > 0 registreras som inleverans. Saldot skrivs aldrig över.
-- Allt eller inget: ett fel på en rad stoppar hela importen och nämner raden.
-- Returnerar {"created": n, "updated": n}.
create or replace function public.import_wines(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r         jsonb;
  v_idx     int := 0;
  v_id      uuid;
  v_sku     text;
  v_created int := 0;
  v_updated int := 0;
  v_bottles int;
begin
  if not (public.is_admin() or public.is_service_role()) then
    raise exception 'Behörighet saknas' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows måste vara en lista' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 500 then
    raise exception 'Högst 500 viner per import' using errcode = '22023';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_idx := v_idx + 1;
    begin
      v_sku := nullif(btrim(r->>'pos_sku'), '');
      if v_sku is null then
        raise exception 'Artikelnummer saknas' using errcode = '22023';
      end if;

      select id into v_id from public.wines where pos_sku = v_sku for update;
      if found then
        update public.wines set
          name                 = coalesce(r->>'name', name),
          producer             = coalesce(r->>'producer', producer),
          vintage              = coalesce((r->>'vintage')::int, vintage),
          country              = coalesce(r->>'country', country),
          region               = coalesce(r->>'region', region),
          grapes               = case when jsonb_typeof(r->'grapes') = 'array'
                                      then array(select jsonb_array_elements_text(r->'grapes')) else grapes end,
          style                = coalesce((r->>'style')::public.wine_style, style),
          tasting_notes        = coalesce(r->>'tasting_notes', tasting_notes),
          food_pairings        = coalesce(r->>'food_pairings', food_pairings),
          bottle_size_cl       = coalesce((r->>'bottle_size_cl')::numeric, bottle_size_cl),
          bottle_price_inc_vat = coalesce((r->>'bottle_price_inc_vat')::numeric, bottle_price_inc_vat),
          glass_price_inc_vat  = coalesce((r->>'glass_price_inc_vat')::numeric, glass_price_inc_vat),
          is_active            = coalesce((r->>'is_active')::boolean, is_active),
          is_by_the_glass      = coalesce((r->>'is_by_the_glass')::boolean, is_by_the_glass),
          body                 = coalesce((r->>'body')::smallint, body),
          sweetness            = coalesce((r->>'sweetness')::smallint, sweetness),
          acidity              = coalesce((r->>'acidity')::smallint, acidity)
        where id = v_id;
        v_updated := v_updated + 1;
      else
        if r->>'name' is null or r->>'style' is null or r->>'bottle_price_inc_vat' is null then
          raise exception 'Nytt vin kräver namn, stil och flaskpris' using errcode = '22023';
        end if;
        insert into public.wines (
          pos_sku, name, producer, vintage, country, region, grapes, style, tasting_notes, food_pairings,
          bottle_size_cl, bottle_price_inc_vat, glass_price_inc_vat, is_active, is_by_the_glass,
          body, sweetness, acidity)
        values (
          v_sku, r->>'name', r->>'producer', (r->>'vintage')::int, r->>'country', r->>'region',
          case when jsonb_typeof(r->'grapes') = 'array'
               then array(select jsonb_array_elements_text(r->'grapes')) else '{}' end,
          (r->>'style')::public.wine_style, r->>'tasting_notes', r->>'food_pairings',
          coalesce((r->>'bottle_size_cl')::numeric, 75),
          (r->>'bottle_price_inc_vat')::numeric, (r->>'glass_price_inc_vat')::numeric,
          coalesce((r->>'is_active')::boolean, true),
          coalesce((r->>'is_by_the_glass')::boolean, r->>'glass_price_inc_vat' is not null),
          (r->>'body')::smallint, (r->>'sweetness')::smallint, (r->>'acidity')::smallint)
        returning id into v_id;
        v_created := v_created + 1;
      end if;

      if r->>'purchase_price_ex_vat' is not null then
        insert into public.wine_costs (wine_id, purchase_price_ex_vat)
        values (v_id, (r->>'purchase_price_ex_vat')::numeric)
        on conflict (wine_id) do update set purchase_price_ex_vat = excluded.purchase_price_ex_vat;
      end if;

      v_bottles := coalesce((r->>'add_bottles')::int, 0);
      if v_bottles > 0 then
        perform public.record_stock_movement(v_id, 'restock', v_bottles, 0, 'Import');
      end if;
    exception when others then
      raise exception 'Rad %: %', v_idx, sqlerrm using errcode = sqlstate;
    end;
  end loop;

  return jsonb_build_object('created', v_created, 'updated', v_updated);
end;
$$;

revoke execute on function public.import_wines(jsonb) from public, anon, authenticated;
grant execute on function public.import_wines(jsonb) to authenticated, service_role;
