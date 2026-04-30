-- 008_assign_published_plan.sql
-- The /api/plans/assign cutover. Schema additions on training_plans plus
-- the SECURITY DEFINER function that walks the published plan's jsonb
-- content and inserts the normalized user-side rows in one transaction.
--
-- TIMEZONE NOTE: this function uses current_date / extract(isodow from
-- current_date), which evaluate in the server's timezone. Users near the
-- midnight boundary (e.g. Chennai) will occasionally see "today" off by
-- one day. Acceptable for v1. The right fix is reading user timezone from
-- profile and computing in that zone — overengineering until it bites.
--
-- INTERNAL_NOTES NOTE: published_plans.internal_notes is admin-only
-- metadata (e.g. "DRAFT v1 — pre-trainer-review"). It is intentionally
-- NOT copied to any user-side row and must never be readable from a
-- user-facing query path.

-- ─── Schema additions on training_plans ─────────────────────────────────
-- Status column lives alongside legacy is_active during the cutover.
-- The assign function writes both. PR 4 drops is_active when /generate dies.
alter table public.training_plans
  add column if not exists status text not null default 'active'
  check (status in ('active','archived','completed'));

update public.training_plans
  set status = case when is_active then 'active' else 'archived' end
  where status = 'active' and is_active is not null;

alter table public.training_plans
  add column if not exists published_plan_id uuid
  references public.published_plans(id);

-- Idempotency key: one active plan per (user, published_plan).
-- The function-level conflict guard separately enforces "one active plan
-- per user, period." The two together: a user may re-assign the same
-- (slug, version) idempotently, but cannot have two different active
-- plans simultaneously.
create unique index if not exists idx_training_plans_active_published
  on public.training_plans(user_id, published_plan_id)
  where status = 'active' and published_plan_id is not null;

create index if not exists idx_training_plans_user_status
  on public.training_plans(user_id, status);

-- ─── Validation helper ──────────────────────────────────────────────────
-- Walks the published_plans.content jsonb and raises 22000 on the first
-- invalid enum value or shape problem. Called inside assign_published_plan
-- BEFORE any DML so failures roll back nothing (no rows yet to roll back).
-- Catches admin-amended bad content at assign time, not at workout-session
-- render time three weeks later.

create or replace function public._validate_published_content(p_content jsonb)
returns void
language plpgsql
as $$
declare
  v_week     jsonb;
  v_workout  jsonb;
  v_exercise jsonb;
  v_phase    text;
  v_type     text;
  v_zone     text;
  v_day      int;
  v_station  text;
  v_week_num int;
begin
  if jsonb_typeof(p_content->'weeks') <> 'array'
     or jsonb_array_length(p_content->'weeks') = 0 then
    raise exception 'content.weeks must be a non-empty array' using errcode = '22000';
  end if;

  for v_week in select * from jsonb_array_elements(p_content->'weeks') loop
    v_week_num := (v_week->>'week_number')::int;
    v_phase    := v_week->>'phase';

    if v_phase not in ('foundation','build','peak','taper') then
      raise exception 'invalid phase % at W%', v_phase, v_week_num
        using errcode = '22000';
    end if;
    if jsonb_typeof(v_week->'workouts') <> 'array' then
      raise exception 'W% missing workouts array', v_week_num
        using errcode = '22000';
    end if;

    for v_workout in select * from jsonb_array_elements(v_week->'workouts') loop
      v_day  := (v_workout->>'day_number')::int;
      v_type := v_workout->>'type';
      v_zone := coalesce(nullif(v_workout->>'intensity_zone',''), 'moderate');

      if v_day is null or v_day < 1 or v_day > 7 then
        raise exception 'invalid day_number % at W%', v_workout->>'day_number', v_week_num
          using errcode = '22000';
      end if;
      if v_type not in ('run','station','hybrid','recovery') then
        raise exception 'invalid type % at W%D%', v_type, v_week_num, v_day
          using errcode = '22000';
      end if;
      if v_zone not in ('recovery','easy','moderate','hard','max') then
        raise exception 'invalid intensity_zone % at W%D%', v_zone, v_week_num, v_day
          using errcode = '22000';
      end if;
      if jsonb_typeof(v_workout->'exercises') <> 'array' then
        raise exception 'W%D% missing exercises array', v_week_num, v_day
          using errcode = '22000';
      end if;

      for v_exercise in select * from jsonb_array_elements(v_workout->'exercises') loop
        v_station := nullif(v_exercise->>'station','');
        if v_station is not null and v_station not in (
          'Ski Erg','Sled Push','Sled Pull','Burpee Broad Jumps',
          'Rowing','Farmers Carry','Sandbag Lunges','Wall Balls'
        ) then
          raise exception 'invalid station % at W%D%', v_station, v_week_num, v_day
            using errcode = '22000';
        end if;
      end loop;
    end loop;
  end loop;
end;
$$;

-- ─── next_workout helper ────────────────────────────────────────────────
-- Earliest workout in a plan whose computed date is >= today.
-- Falls back to the literal first workout if everything is in the past
-- (e.g. race already happened).

create or replace function public._next_workout_id_for_plan(
  p_plan_id    uuid,
  p_start_date date
)
returns uuid
language sql
stable
as $$
  with future as (
    select w.id
    from public.workouts w
    join public.plan_weeks pw on pw.id = w.plan_week_id
    where pw.plan_id = p_plan_id
      and (p_start_date + ((pw.week_number - 1) * 7 + (w.day_number - 1))) >= current_date
    order by pw.week_number, w.day_number
    limit 1
  ),
  literal_first as (
    select w.id
    from public.workouts w
    join public.plan_weeks pw on pw.id = w.plan_week_id
    where pw.plan_id = p_plan_id
    order by pw.week_number, w.day_number
    limit 1
  )
  select id from future
  union all
  select id from literal_first where not exists (select 1 from future)
  limit 1;
$$;

-- ─── Main function: assign_published_plan ───────────────────────────────
-- SECURITY DEFINER + service_role-only execute. The Fastify server is the
-- only caller; it verifies the JWT and passes the user id explicitly.
-- Returns jsonb with a `kind` discriminator: 'created' | 'idempotent' |
-- 'conflict'. The route maps:
--   raised P0002 → 404
--   raised P0001 → 409 (e.g. plan not published)
--   raised 22000 → 422 (validation)
--   kind=conflict → 409 (with existing IDs in payload)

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

  -- 1. Read + status gate. Read inside the txn = source of truth.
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

  -- 2. Idempotency: same (user, published) already active.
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

  -- 3. Conflict guard. A different active plan exists for this user.
  -- Returns kind=conflict with existing IDs so the client can present a
  -- "you already have a plan" UI without a follow-up GET.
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

  -- 4. Validate jsonb shape & enums BEFORE any insert.
  perform public._validate_published_content(v_published.content);

  -- 5. Resolve race_date and start_date.
  -- Rule: read race_date from profiles (onboarding writes it there).
  -- If set, anchor start_date to it: start_date = race_date - total_weeks*7.
  -- If not set, default start_date=today, race_date=today+total_weeks*7.
  -- The user can PATCH /api/plans/active later to re-anchor (PR 3).
  select race_date into v_race_date
    from public.profiles
    where user_id = p_user_id;

  if v_race_date is not null then
    v_start_date := v_race_date - (v_published.total_weeks * 7);
  else
    v_start_date := current_date;
    v_race_date  := current_date + (v_published.total_weeks * 7);
  end if;

  -- Resolve current_week from the date math so a mid-plan assign (e.g.,
  -- race_date already passed week 1) lands the user at the right week.
  -- For start_date in the future or today: current_week = 1.
  -- For start_date in the past: floor((today - start_date) / 7) + 1, clamped
  -- to the plan's total_weeks.
  v_current_week := least(
    v_published.total_weeks,
    greatest(1, ((current_date - v_start_date) / 7)::int + 1)
  );

  -- Resolve current_phase from the published content for the resolved week.
  -- Falls back to week 1's phase if the lookup fails (defensive — validation
  -- has already verified phase enums above).
  select w->>'phase' into v_first_phase
    from jsonb_array_elements(v_published.content->'weeks') w
    where (w->>'week_number')::int = v_current_week
    limit 1;
  v_first_phase := coalesce(
    v_first_phase,
    v_published.content->'weeks'->0->>'phase',
    'foundation'
  );

  -- 6. Insert training_plans. Set both is_active (legacy) and status.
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

  -- 7. Walk weeks → workouts → exercises.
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

  -- 8. Build response. current_day uses server tz (see TIMEZONE NOTE).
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

revoke all on function public._validate_published_content(jsonb) from public;
grant execute on function public._validate_published_content(jsonb) to service_role;

revoke all on function public._next_workout_id_for_plan(uuid, date) from public;
grant execute on function public._next_workout_id_for_plan(uuid, date) to service_role;
