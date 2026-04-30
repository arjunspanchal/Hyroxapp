-- 004_profiles.sql
-- Dedicated, typed profiles table — replaces auth.users.user_metadata blob.
-- Values previously stored in raw_user_meta_data are backfilled at the bottom.

create table if not exists public.profiles (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  full_name           text,
  date_of_birth       date,
  gender              text check (gender in ('Male','Female','Other','Prefer not to say') or gender is null),
  avatar_url          text,

  -- Training identity
  experience_level    text check (experience_level in ('beginner','intermediate','competitive') or experience_level is null),
  days_per_week       int  check (days_per_week between 1 and 7),
  five_k_seconds      int  check (five_k_seconds > 0),

  -- Race target
  race_name           text,
  race_date           date,

  -- Gym & equipment
  gym_name            text,
  gym_location        text,
  available_equipment text[] default '{}'::text[],

  -- Hyrox history
  has_done_hyrox      boolean default false,
  race_count          int     default 0,
  best_time_seconds   int,

  -- State
  onboarded           boolean default false,

  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

-- Touch updated_at on every update
create or replace function public.touch_profiles_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.touch_profiles_updated_at();

-- Auto-create an empty profile row the moment a new auth user is created
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_auth_user_created on auth.users;
create trigger trg_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Row Level Security — each user only sees their own row
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = user_id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = user_id);

-- ── Backfill from auth.users.raw_user_meta_data ──────────────────────────
-- One-time copy so existing users don't lose data. Safe to re-run: on
-- conflict we keep whatever's already in profiles (which means re-running
-- won't overwrite values a user has since edited via the new table).
insert into public.profiles (
  user_id, full_name, date_of_birth, gender, avatar_url,
  experience_level, days_per_week, five_k_seconds,
  race_name, race_date,
  gym_name, gym_location, available_equipment,
  has_done_hyrox, race_count, best_time_seconds,
  onboarded
)
select
  u.id,
  nullif(u.raw_user_meta_data->>'full_name', ''),
  case
    when u.raw_user_meta_data->>'date_of_birth' ~ '^\d{4}-\d{2}-\d{2}$'
      then (u.raw_user_meta_data->>'date_of_birth')::date
    else null
  end,
  nullif(u.raw_user_meta_data->>'gender', ''),
  nullif(u.raw_user_meta_data->>'avatar_url', ''),
  nullif(u.raw_user_meta_data->>'experience_level', ''),
  nullif(u.raw_user_meta_data->>'days_per_week', '')::int,
  nullif(u.raw_user_meta_data->>'five_k_time', '')::int,
  nullif(u.raw_user_meta_data->>'race_name', ''),
  case
    when u.raw_user_meta_data->>'race_date' ~ '^\d{4}-\d{2}-\d{2}$'
      then (u.raw_user_meta_data->>'race_date')::date
    else null
  end,
  nullif(u.raw_user_meta_data->>'gym_name', ''),
  nullif(u.raw_user_meta_data->>'gym_location', ''),
  coalesce(
    (select array_agg(value::text)
     from jsonb_array_elements_text(u.raw_user_meta_data->'available_equipment')),
    '{}'::text[]
  ),
  coalesce((u.raw_user_meta_data->>'has_done_hyrox')::boolean, false),
  coalesce(nullif(u.raw_user_meta_data->>'race_count', '')::int, 0),
  nullif(u.raw_user_meta_data->>'best_time', '')::int,
  coalesce((u.raw_user_meta_data->>'onboarded')::boolean, false)
from auth.users u
on conflict (user_id) do update set
  full_name           = coalesce(public.profiles.full_name, excluded.full_name),
  date_of_birth       = coalesce(public.profiles.date_of_birth, excluded.date_of_birth),
  gender              = coalesce(public.profiles.gender, excluded.gender),
  avatar_url          = coalesce(public.profiles.avatar_url, excluded.avatar_url),
  experience_level    = coalesce(public.profiles.experience_level, excluded.experience_level),
  days_per_week       = coalesce(public.profiles.days_per_week, excluded.days_per_week),
  five_k_seconds      = coalesce(public.profiles.five_k_seconds, excluded.five_k_seconds),
  race_name           = coalesce(public.profiles.race_name, excluded.race_name),
  race_date           = coalesce(public.profiles.race_date, excluded.race_date),
  gym_name            = coalesce(public.profiles.gym_name, excluded.gym_name),
  gym_location        = coalesce(public.profiles.gym_location, excluded.gym_location),
  available_equipment = case
                          when public.profiles.available_equipment = '{}'::text[]
                            then excluded.available_equipment
                          else public.profiles.available_equipment
                        end,
  has_done_hyrox      = public.profiles.has_done_hyrox or excluded.has_done_hyrox,
  race_count          = greatest(public.profiles.race_count, excluded.race_count),
  best_time_seconds   = coalesce(public.profiles.best_time_seconds, excluded.best_time_seconds),
  onboarded           = public.profiles.onboarded or excluded.onboarded;
