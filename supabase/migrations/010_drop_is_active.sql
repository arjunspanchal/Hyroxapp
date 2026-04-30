-- 010_drop_is_active.sql
-- Drops the legacy is_active column from training_plans now that the
-- /api/plans/generate route is gone (PR 4) and `status` is the single
-- source of truth for plan state.
--
-- ─── REWRITES assign_published_plan FROM 008 ────────────────────────────
-- This migration replaces the function definition that 008 created (and
-- that 009 already replaced once during the helper extraction). The body
-- is identical to 009's version except that the INSERT into training_plans
-- no longer writes is_active. If you're grepping for "where does
-- assign_published_plan live now?", the answer is: this file. Future
-- changes to the function body should land in a new migration that does
-- another CREATE OR REPLACE; do not edit historical migrations.
--
-- rebase_active_plan from 009 is unchanged — it never wrote is_active.

-- ─── 1. Drop the column ─────────────────────────────────────────────────
alter table public.training_plans drop column if exists is_active;

-- ─── 2. CREATE OR REPLACE assign_published_plan (no is_active write) ───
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
    current_week, current_phase, status, published_plan_id
  )
  values (
    p_user_id, v_published.tier, v_race_date, v_start_date,
    v_published.total_weeks,
    v_current_week, v_first_phase, 'active', v_published.id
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
