-- DEV DB ONLY. Run BEFORE the PR 3 client cutover lands on dev.
--
-- Archives all existing user-assigned plans so the assign endpoint's
-- conflict guard doesn't reject re-onboarding after the cutover. Legacy
-- /generate-created plans have published_plan_id IS NULL and would
-- otherwise fight the new flow's "one active plan per user" invariant.
--
-- After running, every user (your dev account included) needs to
-- re-onboard once through the new /assign flow.
--
-- DO NOT RUN ON PROD. PR 4 will mass-archive whatever remains as a
-- safety net, but that's a separate change with its own review.

update public.training_plans
   set status    = 'archived',
       is_active = false
 where status = 'active';

select count(*) as archived_count
  from public.training_plans
 where status = 'archived';
