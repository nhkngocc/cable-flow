-- Preserve team editing through the revision-checked Phase 5 RPC.
begin;

revoke update (customer_name,contact_name,channel,original_message,follow_up_draft)
  on public.enquiries from authenticated;
drop policy active_staff_edit on public.enquiries;

-- Reject codes that cannot be entered faithfully through the product picker.
-- Validate new/updated rows without rewriting historical snapshots.
alter table public.inventory_products
  add constraint inventory_products_code_entry_check
  check (
    product_code !~ '[[:cntrl:]]'
    and product_code = btrim(product_code,
      U&'\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
  ) not valid;

commit;
