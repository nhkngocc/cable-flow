-- CF-005 local schema draft. Apply only in an isolated Supabase test database.
begin;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete restrict,
 display_name text not null check (btrim(display_name) <> ''),
 role text not null default 'staff' check (role in ('staff','admin')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.enquiries (
 id uuid primary key default gen_random_uuid(),
 reference text not null unique check (reference ~ '^YC-[0-9]+$'),
 customer_name text not null check (btrim(customer_name) <> ''),
 contact_name text,
 channel text not null check (channel in ('Zalo','Email','Điện thoại','Khác')),
 original_message text,
 status text not null default 'new' check (status in ('new','waiting','ready','done')),
 follow_up_draft text,
 follow_up_sent_at timestamptz,
 archived_at timestamptz,
 revision bigint not null default 0 check (revision >= 0),
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index enquiries_active_status_idx on public.enquiries(status, updated_at desc) where archived_at is null;

create table public.enquiry_items (
 id uuid primary key default gen_random_uuid(),
 enquiry_id uuid not null references public.enquiries(id),
 position integer not null check (position > 0),
 original_requirement text not null check (btrim(original_requirement) <> ''),
 requested_cable_code text,
 interpreted_requirements jsonb not null default '{}' check (jsonb_typeof(interpreted_requirements) = 'object'),
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (enquiry_id, position) deferrable initially immediate,
 unique (enquiry_id, id)
);

create table public.enquiry_replies (
 id uuid primary key default gen_random_uuid(),
 enquiry_id uuid not null references public.enquiries(id),
 body text,
 direction text not null default 'inbound' check (direction in ('inbound','outbound')),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(enquiry_id,id)
);
create index enquiry_replies_timeline_idx on public.enquiry_replies(enquiry_id, created_at);

create table public.enquiry_attachments (
 id uuid primary key default gen_random_uuid(),
 enquiry_id uuid not null references public.enquiries(id),
 reply_id uuid,
 filename text not null check (btrim(filename) <> ''),
 mime_type text not null check (mime_type in ('application/pdf','image/png','image/jpeg','image/webp')),
 byte_size bigint not null check (byte_size between 0 and 10485760),
 storage_object_path text unique,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 foreign key(enquiry_id,reply_id) references public.enquiry_replies(enquiry_id,id)
);
create index enquiry_attachments_parent_idx on public.enquiry_attachments(enquiry_id,reply_id);

create table public.cable_variants (
 id uuid primary key default gen_random_uuid(),
 code text not null check (code ~ '^[^[:space:]]+$' and code = upper(code)),
 cores smallint not null check (cores > 0),
 section_mm2 numeric(10,3) not null check (section_mm2 > 0 and section_mm2 <> 'NaN'::numeric),
 specs jsonb not null default '{}' check (jsonb_typeof(specs) = 'object'),
 catalogue_reference text,
 archived_at timestamptz,
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(code,cores,section_mm2)
);

create table public.inventory_products (
 id uuid primary key default gen_random_uuid(),
 product_code text collate "C" not null unique
   check (product_code <> '' and char_length(product_code) <= 256 and product_code = btrim(product_code)),
 product_name text not null check (btrim(product_name) <> '' and char_length(product_name) <= 1000)
);

create table public.stock_imports (
 id uuid primary key default gen_random_uuid(),
 filename text not null check (btrim(filename) <> ''),
 status text not null default 'staged' check (status in ('staged','validated','active','retired','rejected')),
 row_count integer not null default 0 check (row_count >= 0),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 activated_at timestamptz,
 activated_by uuid references public.profiles(id),
 check ((activated_at is not null) = (activated_by is not null)),
 check ((status in ('active','retired')) = (activated_at is not null)),
 check (status not in ('validated','active','retired') or row_count > 0)
);
create unique index stock_imports_single_active_idx on public.stock_imports(status) where status = 'active';

create table public.stock_levels (
 import_id uuid not null references public.stock_imports(id),
 product_id uuid not null references public.inventory_products(id),
 product_name text not null check (btrim(product_name) <> ''),
 available_m numeric not null check (available_m >= 0 and available_m < 'Infinity'::numeric),
 primary key(import_id,product_id)
);
create index stock_levels_product_idx on public.stock_levels(product_id, import_id);

create table public.cable_rules (
 id uuid primary key default gen_random_uuid(),
 rule_key text not null unique,
 label text not null,
 parameters jsonb not null default '{}' check (jsonb_typeof(parameters) = 'object'),
 source_reference text,
 enabled boolean not null default true,
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.cable_suggestions (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references public.enquiry_items(id),
 variant_id uuid not null references public.cable_variants(id),
 state text not null default 'current' check (state in ('current','rejected','superseded','accepted')),
 reason text not null check (btrim(reason) <> ''),
 rejection_reason text,
 evidence jsonb not null check (jsonb_typeof(evidence) = 'object'),
 stock_import_id uuid,
 product_id uuid references public.inventory_products(id),
 available_m_snapshot numeric check (available_m_snapshot >= 0 and available_m_snapshot < 'Infinity'::numeric),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(item_id,id,variant_id),
 foreign key(stock_import_id,product_id) references public.stock_levels(import_id,product_id),
 check (stock_import_id is null or product_id is not null),
 check ((stock_import_id is null) = (available_m_snapshot is null))
);
create unique index cable_suggestions_one_current_idx on public.cable_suggestions(item_id) where state = 'current';
create index cable_suggestions_history_idx on public.cable_suggestions(item_id,created_at desc);

create table public.cable_decisions (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references public.enquiry_items(id),
 suggestion_id uuid,
 variant_id uuid references public.cable_variants(id),
 product_id uuid references public.inventory_products(id),
 reason text,
 snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
 confirmed_by uuid not null references public.profiles(id),
 confirmed_at timestamptz not null default now(),
 reopened_at timestamptz,
 reopened_by uuid references public.profiles(id),
 unique(item_id,id),
 foreign key(item_id,suggestion_id,variant_id) references public.cable_suggestions(item_id,id,variant_id),
 check ((reopened_at is null) = (reopened_by is null)),
 check (reopened_at is null or reopened_at >= confirmed_at),
 check (product_id is not null or variant_id is not null),
 check (suggestion_id is null or variant_id is not null)
);
create unique index cable_decisions_one_active_idx on public.cable_decisions(item_id) where reopened_at is null;

create table public.quote_references (
 enquiry_id uuid primary key references public.enquiries(id),
 reference text not null unique check (reference ~ '^BG-[0-9]+$'),
 unique (enquiry_id, reference)
);

create table public.quotes (
 id uuid primary key default gen_random_uuid(),
 enquiry_id uuid not null references public.enquiries(id),
 reference text not null check (reference ~ '^BG-[0-9]+$'),
 version integer not null default 1 check (version > 0),
 status text not null default 'draft' check (status in ('draft','finalized','void')),
 currency char(3) not null default 'VND' check (currency = 'VND'),
 vat_percent numeric not null check (vat_percent between 0 and 100 and scale(vat_percent) <= 4),
 customer_snapshot jsonb not null check (jsonb_typeof(customer_snapshot) = 'object'),
 revision bigint not null default 0 check (revision >= 0),
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 finalized_at timestamptz,
 unique(reference,version),
 foreign key (enquiry_id,reference) references public.quote_references(enquiry_id,reference),
 unique(enquiry_id,version),
 unique(enquiry_id,id),
 check (status <> 'finalized' or finalized_at is not null)
);
create index quotes_enquiry_history_idx on public.quotes(enquiry_id,version desc);

create table public.quote_lines (
 id uuid primary key default gen_random_uuid(),
 enquiry_id uuid not null,
 quote_id uuid not null,
 position integer not null check (position > 0),
 source text not null check (source in ('confirmed','manual')),
 item_id uuid,
 decision_id uuid,
 description text not null check (btrim(description) <> ''),
 unit text not null check (btrim(unit) <> ''),
 quantity numeric not null check (quantity > 0 and quantity < 100000000000 and scale(quantity) <= 3),
 cost_unit numeric check (cost_unit >= 0 and cost_unit < 1000000000000 and scale(cost_unit) <= 4),
 markup_percent numeric not null check (markup_percent >= 0 and markup_percent < 100000 and scale(markup_percent) <= 4),
 selling_unit_price numeric generated always as (cost_unit * (1 + markup_percent * 0.01)) stored,
 line_total numeric generated always as (quantity * cost_unit * (1 + markup_percent * 0.01)) stored,
 foreign key(enquiry_id,quote_id) references public.quotes(enquiry_id,id),
 foreign key(enquiry_id,item_id) references public.enquiry_items(enquiry_id,id),
 foreign key(item_id,decision_id) references public.cable_decisions(item_id,id),
 unique(quote_id,position) deferrable initially immediate,
 unique(quote_id,item_id),
 check ((source = 'confirmed' and item_id is not null and decision_id is not null)
     or (source = 'manual' and item_id is null and decision_id is null))
);

create table public.enquiry_feedback (
 id uuid primary key default gen_random_uuid(),
 enquiry_id uuid not null references public.enquiries(id),
 item_id uuid,
 body text not null check (btrim(body) <> ''),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 foreign key (enquiry_id,item_id) references public.enquiry_items(enquiry_id,id)
);

create schema cableflow_private;
revoke all on schema cableflow_private from public, anon, authenticated;

create function cableflow_private.active_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
 select exists (select from public.profiles p
                where p.id = auth.uid() and p.active and p.role in ('staff','admin'))
$$;
revoke all on function cableflow_private.active_staff() from public, anon, authenticated;

-- Lock the owning quote whenever a line changes. The quote update locks the
-- same parent and then inspects the lines before allowing finalization.
create function cableflow_private.guard_quote_line()
returns trigger language plpgsql set search_path = ''
as $$
declare
  parent_id uuid;
  parent_status text;
begin
  if tg_op = 'UPDATE' and new.quote_id is distinct from old.quote_id then
    raise exception 'quote line cannot move between versions' using errcode = '23514';
  end if;
  parent_id := case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
  select status into parent_status from public.quotes where id = parent_id for update;
  if parent_status is distinct from 'draft' then
    raise exception 'quote lines require a draft version' using errcode = '23514';
  end if;
  -- Touch the parent so concurrent finalization at repeatable read cannot
  -- validate against a stale snapshot of the child rows.
  update public.quotes set revision = revision + 1, updated_at = now() where id = parent_id;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;
revoke all on function cableflow_private.guard_quote_line() from public, anon, authenticated;
create trigger guard_quote_line before insert or update or delete on public.quote_lines
for each row execute function cableflow_private.guard_quote_line();

create function cableflow_private.guard_quote_finalization()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' and old.status = 'finalized' then
    raise exception 'finalized quote version is immutable' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.status = 'finalized' then
    if tg_op = 'INSERT' or
       not exists (select from public.quote_lines where quote_id = new.id) or
       exists (select from public.quote_lines where quote_id = new.id and cost_unit is null) then
      raise exception 'all quote lines need a price before finalization' using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;
revoke all on function cableflow_private.guard_quote_finalization() from public, anon, authenticated;
create trigger guard_quote_finalization before insert or update or delete on public.quotes
for each row execute function cableflow_private.guard_quote_finalization();

-- This command is the only client write path to inventory. Validation occurs
-- before any change to the active snapshot and the entire call is atomic.
create function public.activate_inventory_snapshot(p_filename text, p_rows jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  new_import uuid;
begin
  perform from public.profiles where id = actor and active and role = 'admin' for share;
  if not found then
    raise exception 'inventory activation requires Admin' using errcode = '42501';
  end if;
  if p_filename is null or btrim(p_filename) = '' or char_length(p_filename) > 512 or
     jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'invalid snapshot input' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) = 0 then
    raise exception 'inventory snapshot is empty' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_array_elements(p_rows) as rows(entry)
    where jsonb_typeof(entry) is distinct from 'object'
       or jsonb_typeof(entry->'product_code') is distinct from 'string'
       or jsonb_typeof(entry->'product_name') is distinct from 'string'
       or char_length(entry->>'product_code') not between 1 and 256
       or entry->>'product_code' <> btrim(entry->>'product_code')
       or btrim(entry->>'product_name') = ''
       or char_length(entry->>'product_name') > 1000
       or coalesce(jsonb_typeof(entry->'stock_quantity'), '') not in ('string','number')
       or char_length(split_part(entry->>'stock_quantity', '.', 1)) > 1000
       or char_length(split_part(entry->>'stock_quantity', '.', 2)) > 1000
       or (entry->>'stock_quantity') !~ '^[0-9]+([.][0-9]+)?$'
  ) then
    raise exception 'snapshot contains an invalid row' using errcode = '22023';
  end if;
  if exists (
    select from jsonb_array_elements(p_rows) as rows(entry)
    group by (entry->>'product_code') collate "C" having count(*) > 1
  ) then
    raise exception 'snapshot contains duplicate product codes' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(641049, 1);
  insert into public.stock_imports(filename, status, row_count, created_by)
  values (btrim(p_filename), 'validated', jsonb_array_length(p_rows), actor)
  returning id into new_import;

  insert into public.inventory_products(product_code,product_name)
  select entry->>'product_code', btrim(entry->>'product_name')
  from jsonb_array_elements(p_rows) as rows(entry)
  on conflict (product_code) do update set product_name = excluded.product_name;

  insert into public.stock_levels(import_id,product_id,product_name,available_m)
  select new_import, p.id, btrim(entry->>'product_name'), (entry->>'stock_quantity')::numeric
  from jsonb_array_elements(p_rows) as rows(entry)
  join public.inventory_products p on p.product_code = entry->>'product_code';

  update public.stock_imports set status = 'retired' where status = 'active';
  update public.stock_imports set status = 'active', activated_at = now(), activated_by = actor
  where id = new_import;
  return new_import;
end
$$;

create function public.lookup_inventory_stock(p_product_code text)
returns table (product_code text, product_name text, available_m text)
language sql stable security invoker set search_path = ''
as $$
 select p.product_code, p.product_name, level.available_m::text
 from public.inventory_products p
 left join public.stock_imports active on active.status = 'active'
 left join public.stock_levels level on level.import_id = active.id and level.product_id = p.id
 where p.product_code = p_product_code
$$;

-- Default deny. Grant confirmed permissions only after revocation.
do $$
declare t text;
begin
 foreach t in array array[
  'profiles','enquiries','enquiry_items','enquiry_replies','enquiry_attachments',
  'cable_variants','inventory_products','stock_imports','stock_levels','cable_rules','cable_suggestions',
  'cable_decisions','quote_references','quotes','quote_lines','enquiry_feedback'
 ] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated',t);
 end loop;
end $$;

grant usage on schema cableflow_private to authenticated;
grant execute on function cableflow_private.active_staff() to authenticated;
revoke all on function public.activate_inventory_snapshot(text,jsonb) from public, anon, authenticated;
revoke all on function public.lookup_inventory_stock(text) from public, anon, authenticated;
grant execute on function public.activate_inventory_snapshot(text,jsonb) to authenticated;
grant execute on function public.lookup_inventory_stock(text) to authenticated;

grant select on public.profiles to authenticated;
create policy profiles_own_read on public.profiles for select to authenticated
using (id = (select auth.uid()) and active);

do $$
declare t text;
begin
 foreach t in array array[
  'inventory_products','stock_imports','stock_levels',
  'enquiries','enquiry_items','enquiry_replies',
  'quotes','quote_lines','quote_references','cable_decisions'
 ] loop
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy active_staff_read on public.%I for select to authenticated using ((select cableflow_private.active_staff()))',t);
 end loop;
end
$$;

-- Staff can edit team enquiry details. Workflow status/attachments/feedback and
-- multi-row mutation commands retain default deny until their policy is approved.
grant update (customer_name,contact_name,channel,original_message,follow_up_draft)
 on public.enquiries to authenticated;
create policy active_staff_edit on public.enquiries for update to authenticated
using ((select cableflow_private.active_staff())) with check ((select cableflow_private.active_staff()));

create function cableflow_private.track_enquiry_edit()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end
$$;
revoke all on function cableflow_private.track_enquiry_edit() from public, anon, authenticated;
create trigger track_enquiry_edit before update on public.enquiries
for each row execute function cableflow_private.track_enquiry_edit();

-- A draft with missing prices has no customer total. SECURITY INVOKER
-- retains the caller's access rules on quotes and lines.
create view public.quote_totals with (security_invoker = true) as
with subtotal_by_quote as (
 select q.id as quote_id, q.vat_percent,
        case when count(l.id) > 0 and count(l.id) = count(l.line_total)
             then sum(l.line_total) end as subtotal
 from public.quotes q
 left join public.quote_lines l on l.quote_id = q.id
 group by q.id, q.vat_percent
)
select quote_id,
       subtotal,
       subtotal * vat_percent * 0.01 as vat_amount,
       subtotal + subtotal * vat_percent * 0.01 as total
from subtotal_by_quote;
revoke all on table public.quote_totals from public, anon, authenticated;
grant select on public.quote_totals to authenticated;

commit;
