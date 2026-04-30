-- 005_onboarding_v2.sql
-- Expanded onboarding: demographics, division, schedule, fitness baseline.
-- All new columns are nullable so existing rows remain valid.

alter table public.profiles
  add column if not exists age                   int,
  add column if not exists hyrox_category        text,
  add column if not exists division              text,
  add column if not exists motivation            text,
  add column if not exists training_day_indices  int[] default '{}'::int[],
  add column if not exists session_duration_min  int,
  add column if not exists body_weight_kg        numeric,
  add column if not exists row_500m_seconds      int,
  add column if not exists wall_ball_unbroken    int,
  add column if not exists deadlift_ratio        numeric,
  add column if not exists plank_hold_seconds    int;

-- Guard rails
alter table public.profiles
  drop constraint if exists profiles_age_check,
  drop constraint if exists profiles_division_check,
  drop constraint if exists profiles_session_duration_check,
  drop constraint if exists profiles_day_indices_check;

alter table public.profiles
  add constraint profiles_age_check
    check (age is null or (age between 12 and 100)),
  add constraint profiles_division_check
    check (division is null or division in ('Open','Pro','Doubles','Relay')),
  add constraint profiles_session_duration_check
    check (session_duration_min is null or (session_duration_min between 15 and 240)),
  add constraint profiles_day_indices_check
    check (
      training_day_indices is null
      or (
        array_length(training_day_indices, 1) is null
        or (
          (select bool_and(d between 0 and 6) from unnest(training_day_indices) d)
        )
      )
    );
