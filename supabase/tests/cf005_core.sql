-- Run with psql -v ON_ERROR_STOP=1 against a disposable database only.
-- Apply the local schema draft first. All synthetic fixtures roll back.
begin;

insert into auth.users (id) values
 ('00000000-0000-0000-0000-000000000501'),
 ('00000000-0000-0000-0000-000000000502'),
 ('00000000-0000-0000-0000-000000000503');
insert into public.profiles(id, display_name, role, active) values
 ('00000000-0000-0000-0000-000000000501','Synthetic Admin','admin',true),
 ('00000000-0000-0000-0000-000000000502','Synthetic Staff','staff',true),
 ('00000000-0000-0000-0000-000000000503','Synthetic Inactive','staff',false);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000501',true);
select public.activate_inventory_snapshot('synthetic-initial.csv','[
 {"product_code":"TEST-ZERO","product_name":"Old zero","stock_quantity":"0"},
 {"product_code":"TEST-MISSING","product_name":"Omitted later","stock_quantity":"99.003"}
]');

do $$
begin
 if not exists (select from public.lookup_inventory_stock('TEST-ZERO') where available_m = '0') then
   raise exception 'explicit zero was lost';
 end if;
 begin
   perform public.activate_inventory_snapshot('synthetic-duplicate.csv','[
    {"product_code":"TEST-ZERO","product_name":"One","stock_quantity":"1"},
    {"product_code":"TEST-ZERO","product_name":"Two","stock_quantity":"2"}
   ]');
   raise exception 'duplicate snapshot activated';
 exception when invalid_parameter_value then null;
 end;
 begin
   perform public.activate_inventory_snapshot('synthetic-invalid.csv','[
    {"product_code":"TEST-ZERO","product_name":"Invalid quantity","stock_quantity":"-1"}
   ]');
   raise exception 'negative stock activated';
 exception when invalid_parameter_value then null;
 end;
 if (select count(*) from public.stock_imports) <> 1
   or not exists (select from public.stock_imports where status = 'active' and filename = 'synthetic-initial.csv')
   or not exists (select from public.lookup_inventory_stock('TEST-MISSING') where available_m = '99.003') then
   raise exception 'failed import changed initial inventory';
 end if;
end $$;

select public.activate_inventory_snapshot('synthetic-replacement.csv','[
 {"product_code":"TEST-ZERO","product_name":"New zero","stock_quantity":"0"},
 {"product_code":"TEST-DECIMAL","product_name":"Decimal inventory","stock_quantity":"0.1234567890123456789"}
]');

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000502',true);
do $$
begin
 if (select count(*) from public.stock_imports) <> 2
   or (select count(*) from public.stock_levels) <> 4
   or not exists (select from public.stock_levels where product_name = 'Old zero')
   or not exists (select from public.lookup_inventory_stock('TEST-MISSING') where available_m is null)
   or not exists (select from public.lookup_inventory_stock('TEST-ZERO') where available_m = '0')
   or not exists (select from public.lookup_inventory_stock('TEST-DECIMAL') where available_m = '0.1234567890123456789') then
   raise exception 'incorrect staff history or full replacement';
 end if;
 begin
   perform public.activate_inventory_snapshot('forbidden.csv','[]');
   raise exception 'staff can activate snapshot';
 exception when insufficient_privilege then null;
 end;
 begin
   update public.profiles set role = 'admin';
   raise exception 'staff can self-promote';
 exception when insufficient_privilege then null;
 end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000503',true);
do $$
begin
 if exists (select from public.stock_imports) or exists (select from public.lookup_inventory_stock('TEST-ZERO')) then
   raise exception 'inactive staff can see inventory';
 end if;
end $$;

reset role;
set local role anon;
do $$
begin
 begin
   perform from public.stock_imports;
   raise exception 'anon can read inventory';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000501',true);

do $$
declare
 actor uuid := auth.uid();
 enquiry uuid;
 item uuid;
 decision uuid;
 quotation uuid;
 old_product uuid;
 manual_line uuid;
begin
 begin
   insert into public.inventory_products(product_code,product_name) values ('TEST-ZERO','Duplicate');
   raise exception 'table accepted duplicate product code';
 exception when unique_violation then null;
 end;

 insert into public.enquiries(reference,customer_name,channel,created_by,updated_by)
 values ('YC-005','Synthetic Customer','Email',actor,actor) returning id into enquiry;
 insert into public.enquiry_items(enquiry_id,position,original_requirement,created_by,updated_by)
 values (enquiry,1,'Synthetic requirement',actor,actor) returning id into item;
 select id into old_product from public.inventory_products where product_code = 'TEST-MISSING';
 insert into public.cable_decisions(item_id,product_id,snapshot,confirmed_by)
 values (item,old_product,'{}',actor) returning id into decision;
 insert into public.quote_references(enquiry_id,reference) values (enquiry,'BG-005');
 insert into public.quotes(enquiry_id,reference,vat_percent,customer_snapshot,created_by,updated_by)
 values (enquiry,'BG-005',10,'{}',actor,actor) returning id into quotation;
 insert into public.quote_lines(enquiry_id,quote_id,position,source,item_id,decision_id,description,unit,quantity,cost_unit,markup_percent)
 values (enquiry,quotation,1,'confirmed',item,decision,'Unavailable synthetic product','m',10,101,10);
 begin
   insert into public.quote_lines(enquiry_id,quote_id,position,source,item_id,decision_id,description,unit,quantity,cost_unit,markup_percent)
   values (enquiry,quotation,3,'confirmed',item,decision,'Duplicate item','m',1,10,10);
   raise exception 'same item was split into multiple lines';
 exception when unique_violation then null;
 end;
 insert into public.quote_lines(enquiry_id,quote_id,position,source,description,unit,quantity,cost_unit,markup_percent)
 values (enquiry,quotation,2,'manual','Synthetic manual line','m',3,null,0) returning id into manual_line;
 if not exists (select from public.quote_lines where quote_id = quotation and selling_unit_price = 111.1 and line_total = 1111) then
   raise exception 'quote rounded decimal unexpectedly';
 end if;
 if not exists (select from public.quote_lines where id = manual_line and cost_unit is null and line_total is null)
   or not exists (select from public.quote_totals where quote_id = quotation and subtotal is null and vat_amount is null and total is null) then
   raise exception 'missing price was coerced to zero';
 end if;
 begin
   update public.quote_lines set cost_unit = 0.00001 where id = manual_line;
   raise exception 'out-of-contract input precision was silently accepted';
 exception when check_violation then null;
 end;
 begin
   update public.quotes set status = 'finalized', finalized_at = now() where id = quotation;
   raise exception 'finalized a quotation with missing price';
 exception when check_violation then null;
 end;
 update public.quote_lines set cost_unit = 0 where id = manual_line;
 update public.quotes set status = 'finalized', finalized_at = now() where id = quotation;
 if not exists (select from public.quote_lines where id = manual_line and line_total = 0)
   or not exists (select from public.quote_totals where quote_id = quotation and subtotal = 1111 and vat_amount = 111.1 and total = 1222.1)
   or not exists (select from public.lookup_inventory_stock('TEST-MISSING') where available_m is null) then
   raise exception 'zero cost or absent stock was altered';
 end if;
 begin
   update public.quote_lines set cost_unit = 5 where id = manual_line;
   raise exception 'edited a finalized quote';
 exception when check_violation then null;
 end;
end $$;

rollback;
