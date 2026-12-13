begin;

alter table stock_master_private.stock_blocks
  add column block_id uuid not null default gen_random_uuid() unique;

alter table public.cable_decisions
  add column private_stock_block_id uuid references stock_master_private.stock_blocks(block_id);
alter table public.cable_decisions drop constraint cable_decisions_check2;
alter table public.cable_decisions
  add constraint cable_decisions_has_source check (
    (private_stock_block_id is null and (product_id is not null or variant_id is not null))
    or (private_stock_block_id is not null and product_id is null and variant_id is null)
  );

-- The existing four-field stock lookup remains unchanged.
create function public.list_private_stock_choices(p_code text)
returns table (block_id uuid, product_code text, stock_status text, available_m text, updated_date date)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select from public.profiles
     where id = (select auth.uid()) and active and role = 'staff'
  ) then
    raise exception 'active_staff_required' using errcode = '42501';
  end if;
  if p_code is null or btrim(p_code) = '' or char_length(p_code) > 256 then
    raise exception 'invalid_stock_code' using errcode = '22023';
  end if;
  return query
    select b.block_id, b.source_code,
      case when b.quantity_m = 0 then 'out_of_stock' else 'in_stock' end,
      b.quantity_m::text, (s.activated_at at time zone 'Asia/Ho_Chi_Minh')::date
    from stock_master_private.snapshots s
    join stock_master_private.stock_blocks b on b.snapshot_id = s.id
    where s.retired_at is null and b.source_code collate "C" = p_code
    order by b.start_row;
end;
$$;

create function public.cf_confirm_private_stock_block(
  p_enquiry_id uuid, p_item_id uuid, p_block_id uuid, p_code text,
  p_expected_revision bigint, p_reason text
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := cableflow_private.workflow_actor();
  target public.enquiries%rowtype;
  approved_code text;
  position_in_choices bigint;
  new_revision bigint;
begin
  if not exists (select from public.profiles where id = actor and role = 'staff') then
    raise exception 'active_staff_required' using errcode = '42501';
  end if;
  target := cableflow_private.lock_enquiry(p_enquiry_id);
  if target.revision is distinct from p_expected_revision then
    raise exception 'Enquiry has changed' using errcode = '40001';
  end if;
  perform from public.enquiry_items where id = p_item_id and enquiry_id = p_enquiry_id;
  if not found then raise exception 'Enquiry item is unavailable' using errcode = 'P0002'; end if;

  -- Prevent activation from retiring the selected block during confirmation.
  perform pg_advisory_xact_lock_shared(641049, 2);
  select choices.source_code, choices.position
    into approved_code, position_in_choices
  from (
    select b.block_id, b.source_code, row_number() over (order by b.start_row) as position
    from stock_master_private.stock_blocks b
    join stock_master_private.snapshots s on s.id = b.snapshot_id
    where s.retired_at is null and b.source_code collate "C" = p_code
  ) choices where choices.block_id = p_block_id;
  if not found then
    raise exception 'Stock choice changed or mismatches the code' using errcode = 'P0002';
  end if;

  insert into public.cable_decisions (item_id, private_stock_block_id, reason, snapshot, confirmed_by)
    values (p_item_id, p_block_id, nullif(btrim(p_reason), ''),
      jsonb_build_object('product_code', approved_code, 'block_position', position_in_choices), actor);
  update public.enquiries set updated_by = actor where id = p_enquiry_id returning revision into new_revision;
  return new_revision;
end;
$$;

revoke all on function public.list_private_stock_choices(text),
  public.cf_confirm_private_stock_block(uuid,uuid,uuid,text,bigint,text) from public, anon, authenticated;
grant execute on function public.list_private_stock_choices(text),
  public.cf_confirm_private_stock_block(uuid,uuid,uuid,text,bigint,text) to authenticated;

create or replace function public.cf_confirm_product(
  p_enquiry_id uuid, p_item_id uuid, p_product_id uuid, p_expected_revision bigint, p_reason text
)
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := cableflow_private.workflow_actor();
  target public.enquiries%rowtype := cableflow_private.lock_enquiry(p_enquiry_id);
  product public.inventory_products%rowtype;
  new_revision bigint;
begin
  if not exists (select from public.profiles where id = actor and role = 'admin') then
    raise exception 'legacy_confirmation_requires_admin' using errcode = '42501';
  end if;
  if target.revision is distinct from p_expected_revision then
    raise exception 'Enquiry has changed' using errcode = '40001';
  end if;
  perform from public.enquiry_items where id = p_item_id and enquiry_id = p_enquiry_id;
  if not found then raise exception 'Enquiry item is unavailable' using errcode = 'P0002'; end if;
  select * into product from public.inventory_products where id = p_product_id;
  if not found then raise exception 'Product is unavailable' using errcode = 'P0002'; end if;
  insert into public.cable_decisions (item_id, product_id, reason, snapshot, confirmed_by)
  values (p_item_id, product.id, nullif(btrim(p_reason), ''),
          jsonb_build_object('product_code', product.product_code, 'product_name', product.product_name), actor);
  update public.enquiries set updated_by = actor where id = p_enquiry_id returning revision into new_revision;
  return new_revision;
end
$$;

commit;
