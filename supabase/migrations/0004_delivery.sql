-- =============================================================================
-- 0004: Leverans med flera viner
--
-- En leverans från en leverantör innehåller ofta flera viner. Alla rader sparas
-- i en transaktion, så att en halvsparad leverans aldrig ger fel saldo.
-- p_rows: [{"wine_id": "...", "bottles": 6}, ...]. Rader med 0 flaskor hoppas över.
-- Returnerar antal viner som fick inleverans.
-- =============================================================================

create or replace function public.record_delivery(p_rows jsonb, p_note text default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r         jsonb;
  v_bottles int;
  v_n       int := 0;
begin
  perform public.require_staff_or_service();
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows måste vara en lista' using errcode = '22023';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_bottles := coalesce((r->>'bottles')::int, 0);
    if v_bottles < 0 then
      raise exception 'Antal flaskor kan inte vara negativt' using errcode = '22023';
    end if;
    continue when v_bottles = 0;
    perform public.record_stock_movement((r->>'wine_id')::uuid, 'restock', v_bottles, 0, coalesce(nullif(trim(p_note), ''), 'Inleverans'));
    v_n := v_n + 1;
  end loop;

  if v_n = 0 then
    raise exception 'Ange antal flaskor för minst ett vin' using errcode = '22023';
  end if;
  return v_n;
end;
$$;

grant execute on function public.record_delivery(jsonb, text) to authenticated, service_role;
