begin;

-- Quote RLS currently grants team read access to active Staff and Admin only.
-- Resolve the name through the quote, so callers cannot look up arbitrary profiles.
create function cableflow_private.quote_preparer_name(p_quote_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select p.display_name
  from public.quotes q
  join public.profiles p on p.id = q.created_by
  where q.id = p_quote_id
    and (select cableflow_private.active_staff())
$$;

revoke all on function cableflow_private.quote_preparer_name(uuid) from public, anon, authenticated;
grant execute on function cableflow_private.quote_preparer_name(uuid) to authenticated;

create or replace function public.cf_quote_detail(p_quote_id uuid)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select to_jsonb(q) || jsonb_build_object(
    'vat_percent', q.vat_percent::text,
    'prepared_by', cableflow_private.quote_preparer_name(q.id),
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

commit;
