-- 009_rebase_active_plan.sql
-- The PATCH /api/plans/active cutover. Adds rebase_active_plan(user_id, race_date),
-- which re-anchors the user's active plan to a new race_date and recomputes
-- start_date / current_week / current_phase / next_workout_id from date math.
--
-- Wired into the route layer in PR 3 but not called by any client code in
-- this PR. PR 12 (profile-edit) is where the date picker lives. The
-- endpoint ships now to keep the server-side cutover atomic with assign.
--
-- ─── PR 12 UI WARNING (do not lose this) ─────────────────────────────────
-- Rebasing recomputes current_week from the new start_date. Moving race_date
-- earlier can jump a user from week 4 to week 9 — their body hasn't done
-- weeks 5–8. Moving it later can put them pre-plan. v1 does the simplest
-- thing: always recompute, no special handling. PR 12's date picker should
-- surface a warning copy along the lines of:
--   "Changing your race date will reset where you are in your training plan."
-- File this in PR 12's todo so future-you doesn't have to rediscover it.
--
-- ─── PROFILE SYNC ────────────────────────────────────────────────────────
-- This function also updates profiles.race_date so the two stay in sync.
-- Decision rationale: training_plans.race_date and profiles.race_date
-- agreeing is the only sensible invariant; drift is a bug class. Long-term
-- the right move is collapsing race_date to one column (probably on profile)
-- but that's a bigger refactor not worth doing in v1.

-- ─── Helpers (extracted from 008's inline logic) ────────────────────────
-- assign_published_plan and rebase_active_plan share these. Single source of
-- truth for "what week / phase is the user in right now?"

create or replace function public._compute_current_week(
  p_start_date  date,
  p_total_weeks int
)
returns int
language sql
immutable
as $$
  select least(
    p_total_weeks,
    greatest(1, ((current_date - p_start_date) / 7)::int + 1)
  );
$$;

create or replace function public._phase_for_week(
  p_content jsonb,
  p_week    int
)
returns text
language sql
stable
as $$
  select coalesce(
    (select w->>'phase'
       from jsonb_array_elements(p_content->'weeks') w
      where (w->>'week_number')::int = p_week
      limit 1),
    p_content->'weeks'->0->>'phase',
    'foundation'
  );
$$;

revoke all on function public._compute_current_week(date, int) from public;
revoke all on function public._phase_for_week(jsonb, int) from public;
grant execute on function public._compute_current_week(date, int) to service_role;
grant execute on function public._phase_for_week(jsonb, int) to service_role;

-- ─── Refactor assign_published_plan to use the helpers ──────────────────
-- Same behavior as 008, but the inline current_week/current_phase math is
-- replaced with the helpers above. The 27 PR 2 smoke tests must still pass
-- after this — verified by re-running the same harness.

create or replace function public.assign_published_plan(
  p_user_id uuid,
  p_slug    text,
  p_version int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_published     public.published_plans%rowtype;
  v_existing      public.training_plans%rowtype;
  v_other_active  public.training_plans%rowtype;
  v_plan_id       uuid;
  v_race_date     date;
  v_start_date    date;
  v_first_phase   text;
  v_current_week  int;
  v_today_dow     int;
  v_next_workout  uuid;
  v_week          jsonb;
  v_workout       jsonb;
  v_exercise      jsonb;
  v_plan_week_id  uuid;
  v_workout_id    uuid;
begin
  if p_user_id is null then
    raise exception 'p_user_id required' using errcode = '22023';
  end if;

  select * into v_published
    from public.published_plans
    where slug = p_slug and version = p_version;
  if not found then
    raise exception 'published plan not found: %@v%', p_slug, p_version
      using errcode = 'P0002';
  end if;
  if v_published.status <> 'published' then
    raise exception 'plan %@v% has status %, not published',
      p_slug, p_version, v_published.status
      using errcode = 'P0001';
  end if;

  select * into v_existing
    from public.training_plans
    where user_id = p_user_id
      and published_plan_id = v_published.id
      and status = 'active'
    order by created_at desc
    limit 1;

  if found then
    return jsonb_build_object(
      'kind', 'idempotent',
      'plan_id', v_existing.id,
      'published_plan_id', v_published.id,
      'current_week', v_existing.current_week,
      'current_day', extract(isodow from current_date)::int,
      'next_workout_id', public._next_workout_id_for_plan(v_existing.id, v_existing.start_date),
      'total_weeks', v_existing.total_weeks,
      'start_date', v_existing.start_date,
      'race_date', v_existing.race_date
    );
  end if;

  select * into v_other_active
    from public.training_plans
    where user_id = p_user_id and status = 'active'
    order by created_at desc
    limit 1;

  if found then
    return jsonb_build_object(
      'kind', 'conflict',
      'reason', 'one_active_plan_per_user',
      'existing_plan_id', v_other_active.id,
      'existing_published_plan_id', v_other_active.published_plan_id
    );
  end if;

  perform public._validate_published_content(v_published.content);

  select race_date into v_race_date
    from public.profiles
    where user_id = p_user_id;

  if v_race_date is not null then
    v_start_date := v_race_date - (v_published.total_weeks * 7);
  else
    v_start_date := current_date;
    v_race_date  := current_date + (v_published.total_weeks * 7);
  end if;

  v_current_week := public._compute_current_week(v_start_date, v_published.total_weeks);
  v_first_phase  := public._phase_for_week(v_published.content, v_current_week);

  insert into public.training_plans (
    user_id, tier, race_date, start_date, total_weeks,
    current_week, current_phase, is_active, status, published_plan_id
  )
  values (
    p_user_id, v_published.tier, v_race_date, v_start_date,
    v_published.total_weeks,
    v_current_week, v_first_phase, true, 'active', v_published.id
  )
  returning id into v_plan_id;

  for v_week in select * from jsonb_array_elements(v_published.content->'weeks') loop
    insert into public.plan_weeks (plan_id, week_number, phase, focus_areas, description)
    values (
      v_plan_id,
      (v_week->>'week_number')::int,
      v_week->>'phase',
      coalesce(
        (select array_agg(t) from jsonb_array_elements_text(v_week->'focus_areas') t),
        '{}'::text[]
      ),
      v_week->>'description'
    )
    returning id into v_plan_week_id;

    for v_workout in select * from jsonb_array_elements(v_week->'workouts') loop
      insert into public.workouts (
        plan_week_id, day_number, title, type, intensity_zone, estimated_duration
      )
      values (
        v_plan_week_id,
        (v_workout->>'day_number')::int,
        v_workout->>'title',
        v_workout->>'type',
        coalesce(nullif(v_workout->>'intensity_zone',''), 'moderate'),
        nullif(v_workout->>'estimated_duration','')::int
      )
      returning id into v_workout_id;

      for v_exercise in select * from jsonb_array_elements(v_workout->'exercises') loop
        insert into public.exercises (
          workout_id, name, station, sets, reps, weight,
          rest_seconds, duration_seconds, distance_meters, notes, "order"
        )
        values (
          v_workout_id,
          v_exercise->>'name',
          nullif(v_exercise->>'station',''),
          nullif(v_exercise->>'sets','')::int,
          nullif(v_exercise->>'reps','')::int,
          nullif(v_exercise->>'weight',''),
          nullif(v_exercise->>'rest_seconds','')::int,
          nullif(v_exercise->>'duration_seconds','')::int,
          nullif(v_exercise->>'distance_meters','')::int,
          nullif(v_exercise->>'notes',''),
          coalesce((v_exercise->>'order')::int, 0)
        );
      end loop;
    end loop;
  end loop;

  v_today_dow    := extract(isodow from current_date)::int;
  v_next_workout := public._next_workout_id_for_plan(v_plan_id, v_start_date);

  return jsonb_build_object(
    'kind', 'created',
    'plan_id', v_plan_id,
    'published_plan_id', v_published.id,
    'current_week', v_current_week,
    'current_phase', v_first_phase,
    'current_day', v_today_dow,
    'next_workout_id', v_next_workout,
    'total_weeks', v_published.total_weeks,
    'start_date', v_start_date,
    'race_date', v_race_date
  );
end;
$fn$;

-- ─── Main function: rebase_active_plan ──────────────────────────────────

create or replace function public.rebase_active_plan(
  p_user_id   uuid,
  p_race_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_plan          public.training_plans%rowtype;
  v_published     public.published_plans%rowtype;
  v_new_start     date;
  v_current_week  int;
  v_current_phase text;
  v_next_workout  uuid;
begin
  if p_user_id is null or p_race_date is null then
    raise exception 'p_user_id and p_race_date required' using errcode = '22023';
  end if;

  -- Find the active plan for this user.
  select * into v_plan
    from public.training_plans
    where user_id = p_user_id and status = 'active'
    limit 1;

  if not found then
    raise exception 'no active plan to rebase for user %', p_user_id
      using errcode = 'P0002';
  end if;

  -- Look up published content for phase resolution. If the active plan was
  -- created by the legacy /generate route (published_plan_id IS NULL), we
  -- skip the phase update and keep current_phase as-is.
  if v_plan.published_plan_id is not null then
    select * into v_published
      from public.published_plans
      where id = v_plan.published_plan_id;
  end if;

  v_new_start    := p_race_date - (v_plan.total_weeks * 7);
  v_current_week := public._compute_current_week(v_new_start, v_plan.total_weeks);

  if v_published.id is not null then
    v_current_phase := public._phase_for_week(v_published.content, v_current_week);
  end if;
  v_current_phase := coalesce(v_current_phase, v_plan.current_phase);

  update public.training_plans
     set race_date     = p_race_date,
         start_date    = v_new_start,
         current_week  = v_current_week,
         current_phase = v_current_phase
   where id = v_plan.id;

  -- Sync to profile so race_date stays consistent across both surfaces.
  update public.profiles
     set race_date = p_race_date
   where user_id = p_user_id;

  v_next_workout := public._next_workout_id_for_plan(v_plan.id, v_new_start);

  return jsonb_build_object(
    'kind', 'rebased',
    'plan_id', v_plan.id,
    'published_plan_id', v_plan.published_plan_id,
    'current_week', v_current_week,
    'current_phase', v_current_phase,
    'current_day', extract(isodow from current_date)::int,
    'next_workout_id', v_next_workout,
    'total_weeks', v_plan.total_weeks,
    'start_date', v_new_start,
    'race_date', p_race_date
  );
end;
$fn$;

revoke all on function public.rebase_active_plan(uuid, date) from public;
revoke all on function public.rebase_active_plan(uuid, date) from authenticated;
grant execute on function public.rebase_active_plan(uuid, date) to service_role;
