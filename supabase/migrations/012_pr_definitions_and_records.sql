-- 012_pr_definitions_and_records.sql
-- Wrapped in BEGIN/COMMIT so a partial-failure mid-file rolls back
-- cleanly. Postgres DDL is transactional, so the entire schema +
-- seed mutation is atomic.
begin;

-- Personal Record library. Two tables; pr_records joins users to a
-- founder-curated catalog (pr_definitions). One value column populated
-- per row per the definition's unit:
--   unit=seconds  → value_seconds
--   unit=kg       → value_kg
--   unit=reps     → value_reps
-- The CHECK constraint enforces "exactly one value column populated."
-- Unit↔column correctness is enforced at the API layer (server picks
-- the column), not at the DB — DB just guards the cardinality.
--
-- source semantics:
--   manual  — user-entered. Editable + deletable.
--   workout — auto-detected at workout completion. source_ref_id =
--             exercise_logs.id. Deletable, NOT editable (server enforces).
--   race    — reserved for Race History ingest. v1 server returns 400 on
--             this value; the enum value is kept so future ingest does
--             not require an enum migration.
--
-- v1 SCOPE NOTE: auto-detection covers only time-based PRs (running +
-- station, 11 of 16 definitions). Strength PRs (5 of 16) are manual
-- entry only until exercise_logs.actual_weight is normalized to a
-- numeric kg column (separate tracker item:
-- "[infra] Normalize exercise_logs.actual_weight to actual_weight_kg").

create table public.pr_definitions (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  category      text not null check (category in ('running','station','strength')),
  display_name  text not null,
  unit          text not null check (unit in ('seconds','kg','reps')),
  better_when   text not null check (better_when in ('lower','higher')),
  sort_order    int  not null,
  created_at    timestamptz default now()
);

create table public.pr_records (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  pr_definition_id    uuid not null references public.pr_definitions(id) on delete restrict,
  value_seconds       int          check (value_seconds > 0),
  value_kg            numeric(6,2) check (value_kg > 0),
  value_reps          int          check (value_reps > 0),
  achieved_on         date not null,
  source              text not null check (source in ('manual','workout','race')),
  source_ref_id       uuid,
  notes               text,
  created_at          timestamptz default now(),
  unique (user_id, pr_definition_id, achieved_on),
  check (
    (case when value_seconds is not null then 1 else 0 end) +
    (case when value_kg      is not null then 1 else 0 end) +
    (case when value_reps    is not null then 1 else 0 end)
    = 1
  )
);

create index idx_pr_records_user_def_date
  on public.pr_records(user_id, pr_definition_id, achieved_on desc);
create index idx_pr_records_user_recent
  on public.pr_records(user_id, created_at desc);

-- ── RLS ────────────────────────────────────────────────────────────────
alter table public.pr_definitions enable row level security;

drop policy if exists "pr_definitions_read_all" on public.pr_definitions;
create policy "pr_definitions_read_all" on public.pr_definitions
  for select using (true);
-- No insert/update/delete policy → service_role only (RLS bypass).

alter table public.pr_records enable row level security;

drop policy if exists "pr_records_select_own" on public.pr_records;
create policy "pr_records_select_own" on public.pr_records
  for select using (auth.uid() = user_id);

drop policy if exists "pr_records_insert_own" on public.pr_records;
create policy "pr_records_insert_own" on public.pr_records
  for insert with check (auth.uid() = user_id);

drop policy if exists "pr_records_update_own" on public.pr_records;
create policy "pr_records_update_own" on public.pr_records
  for update using (auth.uid() = user_id);

drop policy if exists "pr_records_delete_own" on public.pr_records;
create policy "pr_records_delete_own" on public.pr_records
  for delete using (auth.uid() = user_id);

-- ── Seed: 16 definitions ───────────────────────────────────────────────
insert into public.pr_definitions (slug, category, display_name, unit, better_when, sort_order) values
  -- Running (3, lower=better, seconds)
  ('1km_run',              'running',  '1 km Run',              'seconds', 'lower',  1),
  ('5km_run',              'running',  '5 km Run',              'seconds', 'lower',  2),
  ('10km_run',             'running',  '10 km Run',             'seconds', 'lower',  3),
  -- Station (8, lower=better, seconds)
  ('skierg_1000m',         'station',  'SkiErg 1000m',          'seconds', 'lower', 10),
  ('sled_push_lane',       'station',  'Sled Push (lane)',      'seconds', 'lower', 11),
  ('sled_pull_lane',       'station',  'Sled Pull (lane)',      'seconds', 'lower', 12),
  ('burpee_bj_80m',        'station',  'Burpee Broad Jumps 80m','seconds', 'lower', 13),
  ('rowing_1000m',         'station',  'Rowing 1000m',          'seconds', 'lower', 14),
  ('farmers_lane',         'station',  'Farmers Carry (lane)',  'seconds', 'lower', 15),
  ('sandbag_lunges_lane',  'station',  'Sandbag Lunges (lane)', 'seconds', 'lower', 16),
  ('wall_balls_for_time',  'station',  'Wall Balls (for time)', 'seconds', 'lower', 17),
  -- Strength (5, higher=better; 3 kg + 1 reps + 1 seconds)
  ('back_squat_1rm',       'strength', 'Back Squat 1RM',        'kg',      'higher',20),
  ('deadlift_1rm',         'strength', 'Deadlift 1RM',          'kg',      'higher',21),
  ('bench_press_1rm',      'strength', 'Bench Press 1RM',       'kg',      'higher',22),
  ('pullups_max_reps',     'strength', 'Pull-ups Max Reps',     'reps',    'higher',23),
  ('plank_max_time',       'strength', 'Plank Max Time',        'seconds', 'higher',24);

commit;
