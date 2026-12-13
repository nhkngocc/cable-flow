begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dng-master-stock', 'dng-master-stock', false, 26214400,
        array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);

-- Restrictive even if the project later adds a broad permissive Storage policy.
create policy dng_master_stock_backend_only on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id <> 'dng-master-stock')
with check (bucket_id <> 'dng-master-stock');

create schema stock_master_private;
revoke all on schema stock_master_private from public, anon, authenticated;

create table stock_master_private.snapshots (
  id uuid primary key default gen_random_uuid(),
  version bigint generated always as identity unique,
  sha256 text not null unique check (sha256 ~ '^[a-f0-9]{64}$'),
  object_key text not null unique check (object_key = sha256 || '.xlsx'),
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  activated_by uuid not null references public.profiles(id),
  activated_at timestamptz not null default now(),
  retired_at timestamptz
);

create unique index one_active_master_stock
  on stock_master_private.snapshots ((1)) where retired_at is null;

create table stock_master_private.stock_blocks (
  snapshot_id uuid not null references stock_master_private.snapshots(id),
  start_row integer not null check (start_row > 5),
  stock_row integer not null check (stock_row >= start_row),
  source_code text not null check (length(source_code) <= 256 and btrim(source_code) <> ''),
  quantity_m numeric not null check (quantity_m >= 0 and quantity_m < 'Infinity'::numeric),
  primary key (snapshot_id, start_row)
);

alter table stock_master_private.snapshots enable row level security;
alter table stock_master_private.stock_blocks enable row level security;

create function public.activate_private_master_snapshot(
  p_actor uuid, p_sha256 text, p_size_bytes bigint, p_blocks jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  snapshot stock_master_private.snapshots%rowtype;
  object_name text;
begin
  perform from public.profiles where id = p_actor and role = 'admin' and active for share;
  if not found then
    raise exception 'active_admin_required' using errcode = '42501';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$'
     or p_size_bytes is null or p_size_bytes not between 1 and 26214400
     or jsonb_typeof(p_blocks) is distinct from 'array' then
    raise exception 'invalid_snapshot' using errcode = '22023';
  end if;
  if jsonb_array_length(p_blocks) not between 1 and 1048571 then
    raise exception 'invalid_snapshot' using errcode = '22023';
  end if;
  object_name := p_sha256 || '.xlsx';
  perform pg_advisory_xact_lock(641049, 2);
  select * into snapshot from stock_master_private.snapshots where sha256 = p_sha256;
  if found then
    return jsonb_build_object('id', snapshot.id, 'version', snapshot.version,
      'status', case when snapshot.retired_at is null then 'already_active' else 'historical' end);
  end if;
  perform from storage.objects as objects
    where bucket_id = 'dng-master-stock' and name = object_name
      and objects.metadata->>'size' = p_size_bytes::text;
  if not found then
    raise exception 'private_file_missing' using errcode = '22023';
  end if;

  update stock_master_private.snapshots set retired_at = now() where retired_at is null;
  insert into stock_master_private.snapshots (sha256, object_key, size_bytes, activated_by)
    values (p_sha256, object_name, p_size_bytes, p_actor) returning * into snapshot;

  insert into stock_master_private.stock_blocks (snapshot_id, start_row, stock_row, source_code, quantity_m)
    select snapshot.id, r.start_row, r.stock_row, r.source_code, r.quantity_m
      from jsonb_to_recordset(p_blocks)
        as r(start_row integer, stock_row integer, source_code text, quantity_m numeric);

  return jsonb_build_object('id', snapshot.id, 'version', snapshot.version, 'status', 'activated');
end;
$$;

revoke all on function public.activate_private_master_snapshot(uuid,text,bigint,jsonb)
  from public, anon, authenticated;
grant execute on function public.activate_private_master_snapshot(uuid,text,bigint,jsonb)
  to service_role;

commit;
