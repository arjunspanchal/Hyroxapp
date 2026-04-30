-- PROD ONLY. Run BEFORE migration 010 reaches prod.
--
-- Archives plans created by the legacy /api/plans/generate route — those
-- have published_plan_id IS NULL because they predate the assign cutover.
-- After this runs, the only active plans on prod are the founder-content-
-- backed ones from /api/plans/assign, and the conflict guard's "one
-- active plan per user" invariant holds cleanly going forward.
--
-- Different from supabase/dev-db-wipe.sql: this is scoped to legacy rows
-- only. Real /assign-era plans are left active.
--
-- Safe to re-run: idempotent (only flips rows whose status is already
-- 'active' AND published_plan_id is NULL).

update public.training_plans
   set status = 'archived'
 where status = 'active'
   and published_plan_id is null;

select count(*) as archived_legacy_count
  from public.training_plans
 where status = 'archived' and published_plan_id is null;
