-- Uppgift 2: lager-RPC:er (körs som postgres = serviceroll)
begin;
set search_path = public, extensions;
select plan(17);

insert into wines (id, pos_sku, name, style, bottle_price_inc_vat, glass_price_inc_vat, is_by_the_glass, stock_bottles_sealed, stock_open_cl) values
  ('00000000-0000-0000-0000-000000000001','W1','Glasvin','white',450,110,true,2,10),
  ('00000000-0000-0000-0000-000000000002','W2','Provvin','red',500,120,true,0,10),
  ('00000000-0000-0000-0000-000000000003','W3','Slutvin','red',500,120,true,0,5),
  ('00000000-0000-0000-0000-000000000004','W4','Flaskvin','red',600,null,false,0,75),
  ('00000000-0000-0000-0000-000000000005','W5','Räknevin','red',600,null,false,5,10);
insert into wine_costs (wine_id, purchase_price_ex_vat) values ('00000000-0000-0000-0000-000000000005',150);

-- Glas som öppnar ny flaska
select is((select (r->>'stock_bottles_sealed')::int || '/' || (r->>'stock_open_cl')::numeric
           from (select record_glass_sale('00000000-0000-0000-0000-000000000001', 15, 'E1', 110) r) x),
          '1/70.0', 'glas 15 cl ur 2 flaskor + 10 cl öppnar en flaska och ger 1/70');
select is((select bottles_opened from inventory_movements where external_ref = 'E1'), 1, 'rörelsen anger att en flaska öppnades');
select is((select quantity_cl from inventory_movements where external_ref = 'E1'), -15.0, 'rörelsen har negativ mängd');
select is((select movement_type::text from inventory_movements where external_ref = 'E1'), 'pos_sale_glass', 'typen är pos_sale_glass');

-- Idempotens
select is((select (record_glass_sale('00000000-0000-0000-0000-000000000001', 15, 'E1', 110))->>'duplicate'), 'true', 'samma external_ref ger duplicate');
select is((select stock_open_cl from wines where pos_sku='W1'), 70.0, 'dubblett drar inte lagret igen');

-- Provglas 7,5 cl
select is((select (record_glass_sale('00000000-0000-0000-0000-000000000002', 7.5))->>'is_sold_out'), 'true', 'provglas ur 10 cl ger slutsålt');
select is((select stock_open_cl from wines where pos_sku='W2'), 2.5, 'provglas lämnar 2,5 cl');

-- Försäljning när lagret inte räcker avbryts inte
select lives_ok($$select record_glass_sale('00000000-0000-0000-0000-000000000003', 15, 'E3')$$, 'glas ur 5 cl utan flaskor avbryts inte');
select is((select stock_open_cl from wines where pos_sku='W3'), -10.0, 'saldot blir negativt och syns som avvikelse');

-- Flaskförsäljning utan förseglade flaskor tas från öppnat
select is((select (record_bottle_sale('00000000-0000-0000-0000-000000000004', 1, 'E4', 600))->>'stock_open_cl')::numeric, 0.0, 'flaska ur 0 förseglade + 75 cl ger 0 cl');

-- Retur
select is((select (record_pos_refund('E1', 'R1'))->>'stock_open_cl')::numeric, 85.0, 'retur av glas lägger tillbaka 15 cl');
select is((select (record_pos_refund('E1', 'R1'))->>'duplicate'), 'true', 'retur är idempotent');

-- Inleverans
select is((select (record_stock_movement('00000000-0000-0000-0000-000000000004', 'restock', 6, 0, 'leverans'))->>'stock_bottles_sealed')::int, 6, 'inleverans 6 flaskor');

-- Inventering
select is(submit_inventory_count('2027-01-31', '[{"wine_id":"00000000-0000-0000-0000-000000000005","counted_bottles":4,"counted_open_cl":30}]'::jsonb), 1, 'inventering skriver en rad');
select results_eq(
  $$select c.variance_value_ex_vat, w.stock_bottles_sealed, w.stock_open_cl
    from inventory_counts c join wines w on w.id = c.wine_id where w.pos_sku = 'W5'$$,
  $$values (-110.00::numeric(10,2), 4, 30.0::numeric(6,1))$$,
  'avvikelsen värderas med inköpspris och saldot sätts till räknat');

select ok(pg_get_functiondef('lock_wine'::regproc) ilike '%for update%' and pg_get_functiondef('record_glass_sale'::regproc) ilike '%lock_wine(%', 'glasförsäljningen låser vinraden');
select * from finish();
rollback;
