-- 014_drop_five_k_seconds.sql
-- Wrapped in BEGIN/COMMIT. Backfill + drop-column atomic; if drop
-- fails (e.g., view dependency we missed), backfill rolls back too.
begin;

-- Backfill profiles.five_k_seconds into pr_records (source='manual'),
-- then drop the column. App-side switch to read "most recent 5km_run
-- PR" lives in this PR's server + client changes (not the migration).
--
-- on conflict do nothing handles the (rare) case where a user already
-- has a 5km_run record on the same achieved_on date.

insert into public.pr_records
  (user_id, pr_definition_id, value_seconds, achieved_on, source, notes)
select
  p.user_id,
  d.id,
  p.five_k_seconds,
  coalesce(p.updated_at::date, current_date),
  'manual',
  'Backfilled from profile during PR Library migration (014).'
from public.profiles p
cross join public.pr_definitions d
where p.five_k_seconds is not null
  and d.slug = '5km_run'
on conflict (user_id, pr_definition_id, achieved_on) do nothing;

alter table public.profiles drop column five_k_seconds;

commit;
