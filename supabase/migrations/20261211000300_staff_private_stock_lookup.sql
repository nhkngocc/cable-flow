begin;

create index stock_blocks_lookup_code
  on stock_master_private.stock_blocks (snapshot_id, source_code collate "C", start_row);

-- Exact code only. Return one row per matching block in the active snapshot.
create function public.lookup_private_master_stock(p_code text)
returns table (product_code text, stock_status text, available_m text, updated_date date)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select from public.profiles p
      where p.id = (select auth.uid()) and p.active and p.role in ('staff', 'admin')
  ) then
    raise exception 'active_member_required' using errcode = '42501';
  end if;
  if p_code is null or btrim(p_code) = '' or char_length(p_code) > 256 then
    raise exception 'invalid_stock_code' using errcode = '22023';
  end if;
  return query
    select b.source_code,
           case when b.quantity_m = 0 then 'out_of_stock' else 'in_stock' end,
           b.quantity_m::text,
           (s.activated_at at time zone 'Asia/Ho_Chi_Minh')::date
      from stock_master_private.snapshots s
      join stock_master_private.stock_blocks b on b.snapshot_id = s.id
     where s.retired_at is null and b.source_code collate "C" = p_code
     order by b.start_row;
end;
$$;

revoke all on function public.lookup_private_master_stock(text) from public, anon, authenticated;
grant execute on function public.lookup_private_master_stock(text) to authenticated;

commit;
