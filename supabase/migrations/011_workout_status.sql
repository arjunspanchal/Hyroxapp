-- 011_workout_status.sql
-- Adds workout-level status enum for the same-week swap + skip mechanism
-- introduced in PR 8. Plan-state-machine concerns (pending vs skipped) are
-- orthogonal to log-state (is_completed, written by /:id/complete).
--
-- Decision rationale (option Y from PR 8 preview):
--   status: 'pending' | 'skipped'  ← plan state machine
--   is_completed: boolean          ← log state (untouched, kept as-is)
-- A workout in the wild has one of:
--   pending + is_completed=false   — scheduled, not done
--   pending + is_completed=true    — scheduled, done (happy path)
--   skipped + is_completed=false   — user skipped, no log
--   skipped + is_completed=true    — edge case, possible but rare
-- The "drop is_completed, derive from workout_logs" cleanup is filed for
-- SESSIONS.md as a deferred item.

-- ─── 1. Add status column ───────────────────────────────────────────────
alter table public.workouts
  add column if not exists status text not null default 'pending'
  check (status in ('pending', 'skipped'));

create index if not exists idx_workouts_plan_week_status
  on public.workouts(plan_week_id, status);

-- ─── 2. swap_workouts ───────────────────────────────────────────────────
-- Atomically swaps day_number between two workouts that belong to the same
-- plan_week and the same user. SECURITY DEFINER + service_role-only execute.
-- Server-side enforcement so client cannot cross weeks even with a crafted
-- request — both workouts are loaded fresh and checked here.
--
-- Error model (matches the locked HTTP convention):
--   P0002 → 404  (workout not found / not yours)
--   P0001 + 'cross_week_swap' → 422
--   P0001 + 'same_workout' → 422
--   22023 → 400 (missing required argument)

create or replace function public.swap_workouts(
  p_user_id   uuid,
  p_workout_a uuid,
  p_workout_b uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_a record;
  v_b record;
begin
  if p_user_id is null or p_workout_a is null or p_workout_b is null then
    raise exception 'p_user_id, p_workout_a, p_workout_b required'
      using errcode = '22023';
  end if;
  if p_workout_a = p_workout_b then
    raise exception 'same_workout: cannot swap a workout with itself'
      using errcode = 'P0001';
  end if;

  -- Load both with plan_week + ownership chain. Filtering on user_id at the
  -- query level avoids leaking existence info: if the workout belongs to
  -- another user it returns null, same as if the id is gibberish.
  select w.id, w.day_number, w.plan_week_id
    into v_a
    from public.workouts w
    join public.plan_weeks pw on pw.id = w.plan_week_id
    join public.training_plans tp on tp.id = pw.plan_id
   where w.id = p_workout_a and tp.user_id = p_user_id;

  select w.id, w.day_number, w.plan_week_id
    into v_b
    from public.workouts w
    join public.plan_weeks pw on pw.id = w.plan_week_id
    join public.training_plans tp on tp.id = pw.plan_id
   where w.id = p_workout_b and tp.user_id = p_user_id;

  if v_a.id is null or v_b.id is null then
    raise exception 'workout not found' using errcode = 'P0002';
  end if;
  if v_a.plan_week_id <> v_b.plan_week_id then
    raise exception 'cross_week_swap: workouts belong to different plan_weeks'
      using errcode = 'P0001';
  end if;

  -- Atomic swap. CASE-based update handles both rows in one statement so
  -- there's no intermediate state where two rows share a day_number.
  update public.workouts
     set day_number = case id
       when p_workout_a then v_b.day_number
       when p_workout_b then v_a.day_number
     end
   where id in (p_workout_a, p_workout_b);

  return jsonb_build_object(
    'kind', 'swapped',
    'workout_a_id', p_workout_a,
    'workout_b_id', p_workout_b,
    'new_day_a', v_b.day_number,
    'new_day_b', v_a.day_number
  );
end;
$fn$;

-- ─── 3. set_workout_status ──────────────────────────────────────────────
-- Sets a workout's status to 'pending' or 'skipped'. Locked once the
-- workout's computed date has passed (start_date + (week-1)*7 + (day-1)).
-- Idempotent on same-state input (returns kind='unchanged').

create or replace function public.set_workout_status(
  p_user_id    uuid,
  p_workout_id uuid,
  p_status     text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_workout record;
  v_workout_date date;
begin
  if p_user_id is null or p_workout_id is null then
    raise exception 'p_user_id and p_workout_id required' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('pending', 'skipped') then
    raise exception 'invalid status: %', p_status using errcode = '22000';
  end if;

  select w.id, w.status as current_status, w.day_number,
         pw.week_number, tp.start_date
    into v_workout
    from public.workouts w
    join public.plan_weeks pw on pw.id = w.plan_week_id
    join public.training_plans tp on tp.id = pw.plan_id
   where w.id = p_workout_id and tp.user_id = p_user_id;

  if v_workout.id is null then
    raise exception 'workout not found' using errcode = 'P0002';
  end if;

  v_workout_date := v_workout.start_date
    + ((v_workout.week_number - 1) * 7 + (v_workout.day_number - 1));

  if v_workout_date < current_date then
    raise exception 'workout_locked: date % has passed', v_workout_date
      using errcode = 'P0001';
  end if;

  if v_workout.current_status = p_status then
    return jsonb_build_object(
      'kind', 'unchanged',
      'workout_id', p_workout_id,
      'status', p_status
    );
  end if;

  update public.workouts set status = p_status where id = p_workout_id;

  return jsonb_build_object(
    'kind', 'status_set',
    'workout_id', p_workout_id,
    'status', p_status,
    'previous_status', v_workout.current_status
  );
end;
$fn$;

-- ─── 4. Grants ──────────────────────────────────────────────────────────
revoke all on function public.swap_workouts(uuid, uuid, uuid)        from public;
revoke all on function public.swap_workouts(uuid, uuid, uuid)        from authenticated;
grant  execute on function public.swap_workouts(uuid, uuid, uuid)    to service_role;

revoke all on function public.set_workout_status(uuid, uuid, text)   from public;
revoke all on function public.set_workout_status(uuid, uuid, text)   from authenticated;
grant  execute on function public.set_workout_status(uuid, uuid, text) to service_role;
