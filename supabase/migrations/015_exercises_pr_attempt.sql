-- 015_exercises_pr_attempt.sql
-- Wrapped in BEGIN/COMMIT — column add + backfill + function rewrite
-- is atomic. If any statement fails, the whole migration rolls back
-- and the DB is back to its pre-015 state.
begin;

-- Adds pr_attempt to user-side exercises rows so the workout-completion
-- handler can read the tag at runtime without a positional jsonb lookup
-- back into published_plans.content (which would be cleverness that
-- breaks silently when weeks/order positions drift).
--
-- Three things in one file:
--   1. Add the pr_attempt column to exercises.
--   2. Backfill from each active plan's published content via JOIN.
--   3. CREATE OR REPLACE assign_published_plan to copy the field on
--      every future assign.
--
-- Plans created by the legacy /generate route (published_plan_id is
-- null) have nothing to backfill; pr_attempt stays null on those rows.

-- ── 1. Column ──────────────────────────────────────────────────────────
alter table public.exercises
  add column if not exists pr_attempt text;

create index if not exists idx_exercises_pr_attempt
  on public.exercises(pr_attempt) where pr_attempt is not null;

-- ── 2. Backfill ────────────────────────────────────────────────────────
-- Walks each active training_plan's published_plans.content jsonb,
-- joining on (week_number, day_number, exercise."order") to find the
-- matching tag. Lateral joins keep the SQL readable and avoid the
-- jsonpath-string construction approach (which is fragile).
with src as (
  select e.id as exercise_id,
         ex.value->>'pr_attempt' as pr_attempt
    from public.exercises e
    join public.workouts        w  on w.id  = e.workout_id
    join public.plan_weeks      pw on pw.id = w.plan_week_id
    join public.training_plans  tp on tp.id = pw.plan_id
    join public.published_plans pp on pp.id = tp.published_plan_id
    cross join lateral jsonb_array_elements(pp.content->'weeks')      as wk(value)
    cross join lateral jsonb_array_elements(wk.value->'workouts')     as wo(value)
    cross join lateral jsonb_array_elements(wo.value->'exercises')    as ex(value)
   where tp.status = 'active'
     and tp.published_plan_id is not null
     and (wk.value->>'week_number')::int = pw.week_number
     and (wo.value->>'day_number')::int  = w.day_number
     and (ex.value->>'order')::int       = e."order"
     and ex.value ? 'pr_attempt'
)
update public.exercises e
   set pr_attempt = src.pr_attempt
  from src
 where e.id = src.exercise_id
   and src.pr_attempt is not null;

-- ── 3. assign_published_plan rewrite ───────────────────────────────────
-- Body is the 009 version, with exactly one diff in the exercises
-- insert: pr_attempt is now copied from the published content jsonb.
-- The diff is annotated `>>> CHANGE` for review.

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
          rest_seconds, duration_seconds, distance_meters, notes, "order",
          pr_attempt   -- >>> CHANGE (015): copy pr_attempt tag from content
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
          coalesce((v_exercise->>'order')::int, 0),
          nullif(v_exercise->>'pr_attempt','')   -- >>> CHANGE (015)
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

revoke all on function public.assign_published_plan(uuid, text, int) from public;
revoke all on function public.assign_published_plan(uuid, text, int) from authenticated;
grant execute on function public.assign_published_plan(uuid, text, int) to service_role;

commit;
