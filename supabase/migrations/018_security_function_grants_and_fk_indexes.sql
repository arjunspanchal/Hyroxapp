-- 018_security_function_grants_and_fk_indexes.sql
-- Applied to dev (frpfgpdknrxxxvyojyev) on 2026-07-02 via MCP execute_sql.
--
-- [SECURITY — the important one]
-- The plan-mutation functions are SECURITY DEFINER and take p_user_id as a
-- parameter. They are called ONLY by the API server through the service role
-- (which bypasses grants). But PostgREST exposes any EXECUTE-granted function
-- at /rest/v1/rpc/<name>, and these were executable by `anon` and
-- `authenticated` — meaning anyone holding the public anon key could call
-- e.g. rebase_active_plan(<victim uuid>, <date>) and mutate ANOTHER user's
-- plan. Flagged by the Supabase security advisor (lint 0028/0029).
-- Fix: revoke EXECUTE from client roles; service_role keeps access.

revoke execute on function public.assign_published_plan(uuid, text, integer) from anon, authenticated, public;
revoke execute on function public.rebase_active_plan(uuid, date) from anon, authenticated, public;
revoke execute on function public.set_workout_status(uuid, uuid, text) from anon, authenticated, public;
revoke execute on function public.swap_workouts(uuid, uuid, uuid) from anon, authenticated, public;
-- Trigger-only; never a callable RPC.
revoke execute on function public.handle_new_user() from anon, authenticated, public;

-- [PERF — cheap, advisor-flagged] Covering indexes for unindexed FKs.
create index if not exists idx_pr_records_definition on public.pr_records (pr_definition_id);
create index if not exists idx_training_plans_published_plan on public.training_plans (published_plan_id);
create index if not exists idx_workout_logs_workout on public.workout_logs (workout_id);
