-- Technicians bill their own repairs and close the job themselves (Eslam,
-- 2026-12-11). Cash a technician takes goes to their custody automatically
-- (post_repair_money), and is handed over to the drawer later.
update public.permissions
set default_roles = array['cashier', 'technician']
where code = 'repairs.bill';
