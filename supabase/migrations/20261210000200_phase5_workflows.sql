-- Approved Phase 5 local workflow commands. Run in an isolated Supabase project.
begin;

create sequence cableflow_private.enquiry_reference_seq;
create sequence cableflow_private.quote_reference_seq;

create function cableflow_private.workflow_actor()
returns uuid
language plpgsql security invoker
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  perform from public.profiles
   where id = actor and active and role in ('staff', 'admin')
   for share;
  if not found then
    raise exception 'Active staff membership is required' using errcode = '42501';
  end if;
  return actor;
end
$$;

create function cableflow_private.lock_enquiry(p_id uuid)
returns public.enquiries
language plpgsql security invoker
set search_path = ''
as $$
declare
  target public.enquiries%rowtype;
begin
  select * into target from public.enquiries where id = p_id and archived_at is null for update;
  if not found then
    raise exception 'Enquiry is unavailable' using errcode = 'P0002';
  end if;
  return target;
end
$$;

create function cableflow_private.validate_enquiry_header(p_enquiry jsonb)
returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if jsonb_typeof(p_enquiry) is distinct from 'object' then
    raise exception 'Enquiry must be an object' using errcode = '22023';
  end if;
  if p_enquiry - array['customer_name','contact_name','channel','original_message','follow_up_draft'] <> '{}'::jsonb
   or exists (select from jsonb_each(p_enquiry) e where jsonb_typeof(e.value) not in ('string', 'null')) then
    raise exception 'Invalid or unapproved enquiry fields' using errcode = '22023';
  end if;
end
$$;

create function cableflow_private.save_enquiry_items(p_enquiry_id uuid, p_items jsonb, p_actor uuid)
returns void
language plpgsql security invoker
set search_path = ''
as $$
declare
  item record;
  item_id uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Enquiry items must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'At least one enquiry item is required' using errcode = '22023';
  end if;
  if exists (select from jsonb_array_elements(p_items) entry where jsonb_typeof(entry) <> 'object') then
    raise exception 'Invalid enquiry item' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_array_elements(p_items) i
     where i - array['id','original_requirement','requested_cable_code','interpreted_requirements'] <> '{}'::jsonb
        or jsonb_typeof(i->'original_requirement') is distinct from 'string'
        or coalesce(jsonb_typeof(i->'id'), 'null') not in ('string','null')
        or coalesce(jsonb_typeof(i->'requested_cable_code'), 'null') not in ('string','null')
        or coalesce(jsonb_typeof(i->'interpreted_requirements'), 'object') <> 'object'
  ) then
    raise exception 'Invalid or unapproved enquiry item fields' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_array_elements(p_items) i
     where i->>'id' is not null group by (i->>'id')::uuid having count(*) > 1
  ) then
    raise exception 'Duplicate enquiry item ID' using errcode = '22023';
  end if;
  if exists (
    select from public.enquiry_items existing where existing.enquiry_id = p_enquiry_id
     and not exists (
       select from jsonb_array_elements(p_items) i where (i->>'id')::uuid = existing.id
     )
  ) then
    raise exception 'Removing enquiry items is not supported' using errcode = '22023';
  end if;

  set constraints public.enquiry_items_enquiry_id_position_key deferred;
  for item in select value, ordinality from jsonb_array_elements(p_items) with ordinality loop
    item_id := (item.value->>'id')::uuid;
    if item_id is null then
      insert into public.enquiry_items (
        enquiry_id, position, original_requirement, requested_cable_code,
        interpreted_requirements, created_by, updated_by
      ) values (
        p_enquiry_id, item.ordinality, item.value->>'original_requirement',
        item.value->>'requested_cable_code', coalesce(item.value->'interpreted_requirements', '{}'::jsonb),
        p_actor, p_actor
      );
    else
      update public.enquiry_items set position = item.ordinality,
        original_requirement = item.value->>'original_requirement',
        requested_cable_code = case when item.value ? 'requested_cable_code'
                                    then item.value->>'requested_cable_code' else requested_cable_code end,
        interpreted_requirements = coalesce(item.value->'interpreted_requirements', interpreted_requirements),
        updated_by = p_actor, updated_at = now()
      where id = item_id and enquiry_id = p_enquiry_id;
      if not found then
        raise exception 'Enquiry item is unavailable' using errcode = 'P0002';
      end if;
    end if;
  end loop;
  set constraints public.enquiry_items_enquiry_id_position_key immediate;
end
$$;

create function public.cf_create_enquiry(p_enquiry jsonb, p_items jsonb)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := cableflow_private.workflow_actor();
  enquiry_id uuid;
begin
  perform cableflow_private.validate_enquiry_header(p_enquiry);
  loop
    insert into public.enquiries (
      reference, customer_name, contact_name, channel, original_message, follow_up_draft,
      created_by, updated_by
    ) values (
      'YC-' || nextval('cableflow_private.enquiry_reference_seq'), p_enquiry->>'customer_name',
      p_enquiry->>'contact_name', p_enquiry->>'channel', p_enquiry->>'original_message',
      p_enquiry->>'follow_up_draft', actor, actor
    ) on conflict (reference) do nothing returning id into enquiry_id;
    exit when found;
  end loop;
  perform cableflow_private.save_enquiry_items(enquiry_id, p_items, actor);
  return enquiry_id;
end
$$;

create function public.cf_update_enquiry(
  p_enquiry_id uuid, p_expected_revision bigint, p_enquiry jsonb, p_items jsonb
)
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := cableflow_private.workflow_actor();
  target public.enquiries%rowtype := cableflow_private.lock_enquiry(p_enquiry_id);
  new_revision bigint;
begin
  if target.revision is distinct from p_expected_revision then
    raise exception 'Enquiry has changed' using errcode = '40001';
  end if;
  perform cableflow_private.validate_enquiry_header(p_enquiry);
  if p_items is not null and p_items <> 'null'::jsonb then
    perform cableflow_private.save_enquiry_items(p_enquiry_id, p_items, actor);
  end if;
  update public.enquiries set
    customer_name = case when p_enquiry ? 'customer_name' then p_enquiry->>'customer_name' else customer_name end,
    contact_name = case when p_enquiry ? 'contact_name' then p_enquiry->>'contact_name' else contact_name end,
    channel = case when p_enquiry ? 'channel' then p_enquiry->>'channel' else channel end,
    original_message = case when p_enquiry ? 'original_message' then p_enquiry->>'original_message' else original_message end,
    follow_up_draft = case when p_enquiry ? 'follow_up_draft' then p_enquiry->>'follow_up_draft' else follow_up_draft end,
    updated_by = actor
  where id = p_enquiry_id returning revision into new_revision;
  return new_revision;
end
$$;

create function public.cf_add_enquiry_reply(
  p_enquiry_id uuid, p_expected_revision bigint, p_direction text, p_body text
)
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := cableflow_private.workflow_actor();
  target public.enquiries%rowtype := cableflow_private.lock_enquiry(p_enquiry_id);
  new_revision bigint;
begin
  if target.revision is distinct from p_expected_revision then
    raise exception 'Enquiry has changed' using errcode = '40001';
  end if;
  if p_body is null or btrim(p_body) = '' or p_direction is null
     or p_direction not in ('inbound', 'outbound') then
    raise exception 'Reply direction and body are required' using errcode = '22023';
  end if;
  insert into public.enquiry_replies (enquiry_id, direction, body, created_by)
  values (p_enquiry_id, p_direction, p_body, actor);
  update public.enquiries set updated_by = actor where id = p_enquiry_id returning revision into new_revision;
  return new_revision;
end
$$;

create function public.cf_confirm_product(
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

create function public.cf_save_quote(
  p_enquiry_id uuid, p_quote_id uuid, p_expected_revision bigint, p_vat_percent text,
  p_lines jsonb, p_finalize boolean
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := cableflow_private.workflow_actor();
  target public.enquiries%rowtype := cableflow_private.lock_enquiry(p_enquiry_id);
  quote public.quotes%rowtype;
  quote_reference text;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or p_finalize is null or
     p_vat_percent is null or p_vat_percent !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'Invalid quote input' using errcode = '22023';
  end if;
  if exists (select from jsonb_array_elements(p_lines) l where jsonb_typeof(l) <> 'object') then
    raise exception 'Invalid quote line' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_array_elements(p_lines) l
    where l - array['source','item_id','decision_id','description','unit','quantity','cost_unit','markup_percent'] <> '{}'::jsonb
       or coalesce(l->>'source', '') not in ('confirmed','manual')
       or jsonb_typeof(l->'description') is distinct from 'string'
       or jsonb_typeof(l->'unit') is distinct from 'string'
       or jsonb_typeof(l->'quantity') is distinct from 'string'
       or (l->>'quantity') !~ '^[0-9]+(\.[0-9]+)?$'
       or jsonb_typeof(l->'markup_percent') is distinct from 'string'
       or (l->>'markup_percent') !~ '^[0-9]+(\.[0-9]+)?$'
       or coalesce(jsonb_typeof(l->'cost_unit'), 'null') not in ('string', 'null')
       or ((l->>'cost_unit') is not null and (l->>'cost_unit') !~ '^[0-9]+(\.[0-9]+)?$')
       or (l->>'source' = 'confirmed' and not exists (
        select from public.cable_decisions d join public.enquiry_items i on i.id = d.item_id
         where d.id = (l->>'decision_id')::uuid and i.id = (l->>'item_id')::uuid
           and i.enquiry_id = p_enquiry_id and d.reopened_at is null
       ))
  ) then
    raise exception 'Invalid or unapproved quote line fields' using errcode = '22023';
  end if;

  if p_quote_id is null then
    if p_expected_revision is not null then
      raise exception 'New quotes cannot have a previous revision' using errcode = '22023';
    end if;
    select reference into quote_reference from public.quote_references where enquiry_id = p_enquiry_id;
    if not found then
      loop
        insert into public.quote_references(enquiry_id, reference)
        values (p_enquiry_id, 'BG-' || nextval('cableflow_private.quote_reference_seq'))
        on conflict (reference) do nothing returning reference into quote_reference;
        exit when found;
      end loop;
    end if;
    insert into public.quotes (
      enquiry_id, reference, version, vat_percent, customer_snapshot, created_by, updated_by
    ) values (
      p_enquiry_id, quote_reference,
      (select coalesce(max(q.version), 0) + 1 from public.quotes q where q.enquiry_id = p_enquiry_id),
      p_vat_percent::numeric,
      jsonb_build_object('customer_name', target.customer_name, 'contact_name', target.contact_name),
      actor, actor
    ) returning * into quote;
  else
    select * into quote from public.quotes q where q.id = p_quote_id and q.enquiry_id = p_enquiry_id for update;
    if not found then raise exception 'Quote is unavailable' using errcode = 'P0002'; end if;
    if quote.revision is distinct from p_expected_revision or quote.status <> 'draft' then
      raise exception 'Quote has changed or is not a draft' using errcode = '40001';
    end if;
    update public.quotes set vat_percent = p_vat_percent::numeric, updated_by = actor,
      customer_snapshot = jsonb_build_object('customer_name', target.customer_name, 'contact_name', target.contact_name),
      revision = revision + 1, updated_at = now()
    where id = quote.id;
    delete from public.quote_lines where quote_id = quote.id;
  end if;

  insert into public.quote_lines (
    enquiry_id, quote_id, position, source, item_id, decision_id, description, unit,
    quantity, cost_unit, markup_percent
  )
  select p_enquiry_id, quote.id, l.ordinality, l.value->>'source',
         (l.value->>'item_id')::uuid, (l.value->>'decision_id')::uuid,
         l.value->>'description', l.value->>'unit', (l.value->>'quantity')::numeric,
         (l.value->>'cost_unit')::numeric, (l.value->>'markup_percent')::numeric
    from jsonb_array_elements(p_lines) with ordinality l;

  if p_finalize then
    update public.quotes set status = 'finalized', finalized_at = now(),
      updated_by = actor, updated_at = now(), revision = revision + 1
    where id = quote.id;
  end if;
  return quote.id;
end
$$;

-- SECURITY INVOKER retains the approved cost-price and team quote read policies.
create function public.cf_quote_detail(p_quote_id uuid)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select to_jsonb(q) || jsonb_build_object(
    'vat_percent', q.vat_percent::text,
    'subtotal', t.subtotal::text, 'vat_amount', t.vat_amount::text, 'total', t.total::text,
    'lines', coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object(
      'quantity', l.quantity::text, 'cost_unit', l.cost_unit::text,
      'markup_percent', l.markup_percent::text, 'selling_unit_price', l.selling_unit_price::text,
      'line_total', l.line_total::text
    ) order by l.position) from public.quote_lines l where l.quote_id = q.id), '[]'::jsonb)
  )
  from public.quotes q join public.quote_totals t on t.quote_id = q.id
  where q.id = p_quote_id
$$;

revoke all on function cableflow_private.workflow_actor() from public, anon, authenticated;
revoke all on function cableflow_private.lock_enquiry(uuid) from public, anon, authenticated;
revoke all on function cableflow_private.validate_enquiry_header(jsonb) from public, anon, authenticated;
revoke all on function cableflow_private.save_enquiry_items(uuid,jsonb,uuid) from public, anon, authenticated;

revoke all on function public.cf_create_enquiry(jsonb,jsonb),
  public.cf_update_enquiry(uuid,bigint,jsonb,jsonb), public.cf_add_enquiry_reply(uuid,bigint,text,text),
  public.cf_confirm_product(uuid,uuid,uuid,bigint,text), public.cf_save_quote(uuid,uuid,bigint,text,jsonb,boolean),
  public.cf_quote_detail(uuid) from public, anon, authenticated;
grant execute on function public.cf_create_enquiry(jsonb,jsonb),
  public.cf_update_enquiry(uuid,bigint,jsonb,jsonb), public.cf_add_enquiry_reply(uuid,bigint,text,text),
  public.cf_confirm_product(uuid,uuid,uuid,bigint,text), public.cf_save_quote(uuid,uuid,bigint,text,jsonb,boolean),
  public.cf_quote_detail(uuid) to authenticated;

commit;
