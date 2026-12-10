-- Eslam (2026-12-10): the technician prices the repair; there is no "price told
-- to the customer" to stay under and no customer-approval step. Keep the
-- function so existing callers work, but let every price through.
create or replace function ash_private.check_price_increase(job public.repair_jobs, new_price numeric,
  agreed boolean, note text, operation uuid)
returns numeric language plpgsql security definer set search_path = ''
as $$
begin
  return new_price;
end;
$$;
