-- Run after the CF-005 migration on a disposable PostgreSQL database.
begin;

insert into auth.users(id) values
 ('00000000-0000-0000-0000-000000000541'),
 ('00000000-0000-0000-0000-000000000542'),
 ('00000000-0000-0000-0000-000000000543');
insert into public.profiles(id,display_name,role) values
 ('00000000-0000-0000-0000-000000000541','Synthetic Admin','admin'),
 ('00000000-0000-0000-0000-000000000542','Synthetic Staff','staff');

insert into public.enquiries(id,reference,customer_name,channel,created_by,updated_by)
values ('00000000-0000-0000-0000-000000000544','YC-0541','Synthetic enquiry','Email',
        '00000000-0000-0000-0000-000000000541','00000000-0000-0000-0000-000000000541');
insert into public.quote_references(enquiry_id,reference)
values ('00000000-0000-0000-0000-000000000544','BG-0541');
insert into public.quotes(id,enquiry_id,reference,vat_percent,customer_snapshot,created_by,updated_by)
values ('00000000-0000-0000-0000-000000000545','00000000-0000-0000-0000-000000000544',
        'BG-0541',10,'{}','00000000-0000-0000-0000-000000000541','00000000-0000-0000-0000-000000000541');
insert into public.quote_lines(enquiry_id,quote_id,position,source,description,unit,quantity,cost_unit,markup_percent)
values ('00000000-0000-0000-0000-000000000544','00000000-0000-0000-0000-000000000545',
        1,'manual','Synthetic item','m',10,101,10);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000542',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000542","user_metadata":{"role":"admin"}}',true);
do $$
begin
 if (select count(*) from public.profiles) <> 1
    or not exists (select from public.profiles where id = auth.uid() and role = 'staff') then
   raise exception 'cross-profile access or incorrect Staff role';
 end if;
 if not exists (select from public.quote_lines where cost_unit = 101)
    or not exists (select from public.quote_totals where total = 1222.1) then
   raise exception 'Staff cannot read team costs or totals';
 end if;
 update public.enquiries set customer_name = 'Synthetic Staff edit' where reference = 'YC-0541';
 if not exists (select from public.enquiries where reference = 'YC-0541'
   and revision = 1 and updated_by = auth.uid() and created_by = '00000000-0000-0000-0000-000000000541'
   and customer_name = 'Synthetic Staff edit') then
   raise exception 'Staff edit failed or actor/revision was not recorded';
 end if;
 begin
   update public.enquiries set status = 'done' where reference = 'YC-0541';
   raise exception 'Staff bypassed status lifecycle';
 exception when insufficient_privilege then null;
 end;
 begin
   update public.enquiries set updated_by = '00000000-0000-0000-0000-000000000541' where reference = 'YC-0541';
   raise exception 'Staff forged audit actor';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.activate_inventory_snapshot('synthetic.csv','[{"product_code":"TEST","product_name":"Synthetic","stock_quantity":"0"}]');
   raise exception 'untrusted role metadata granted inventory activation';
 exception when insufficient_privilege then null;
 end;
 begin
   perform from public.enquiry_feedback;
   raise exception 'feedback leaked to Staff';
 exception when insufficient_privilege then null;
 end;
 begin
   perform from public.enquiry_attachments;
   raise exception 'attachments leaked to Staff';
 exception when insufficient_privilege then null;
 end;
end $$;

reset role;
update public.profiles set active = false where id = '00000000-0000-0000-0000-000000000542';
set local role authenticated;
do $$
declare actor text;
begin
 foreach actor in array array[
   '00000000-0000-0000-0000-000000000542',
   '00000000-0000-0000-0000-000000000543'
 ] loop
   perform set_config('request.jwt.claim.sub',actor,true);
   perform set_config('request.jwt.claims',jsonb_build_object('sub',actor)::text,true);
   if exists (select from public.enquiries)
      or exists (select from public.profiles)
      or exists (select from public.quote_lines)
      or exists (select from public.quote_totals)
      or exists (select from public.stock_imports) then
     raise exception 'inactive or unprovisioned identity read business data';
   end if;
   update public.enquiries set customer_name = 'Unauthorized edit';
   if found then raise exception 'inactive or unprovisioned identity edited data'; end if;
 end loop;
end $$;

reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{}',true);
do $$
begin
 begin
   perform from public.enquiries;
   raise exception 'anon accessed enquiries';
 exception when insufficient_privilege then null;
 end;
 begin
   perform from public.quote_totals;
   raise exception 'anon accessed quote totals';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
rollback;
