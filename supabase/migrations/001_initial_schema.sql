-- HYROX Training App — Initial Schema
-- Run this in the Supabase SQL Editor

-- User profiles (extends auth.users)
create table public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  email text not null,
  full_name text,
  experience_level text check (experience_level in ('beginner', 'intermediate', 'competitive')),
  race_date date,
  days_per_week integer default 4 check (days_per_week between 2 and 7),
  five_k_time integer, -- seconds
  available_equipment text[] default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Training plans
create table public.training_plans (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  tier text not null check (tier in ('beginner', 'intermediate', 'competitive')),
  race_date date,
  start_date date not null default current_date,
  total_weeks integer not null,
  current_week integer default 1,
  current_phase text default 'foundation' check (current_phase in ('foundation', 'build', 'peak', 'taper')),
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Plan weeks
create table public.plan_weeks (
  id uuid default gen_random_uuid() primary key,
  plan_id uuid references public.training_plans(id) on delete cascade not null,
  week_number integer not null,
  phase text not null check (phase in ('foundation', 'build', 'peak', 'taper')),
  focus_areas text[] default '{}',
  description text,
  unique(plan_id, week_number)
);

-- Workouts
create table public.workouts (
  id uuid default gen_random_uuid() primary key,
  plan_week_id uuid references public.plan_weeks(id) on delete cascade not null,
  day_number integer not null check (day_number between 1 and 7),
  title text not null,
  type text not null check (type in ('run', 'station', 'hybrid', 'recovery')),
  intensity_zone text default 'moderate' check (intensity_zone in ('recovery', 'easy', 'moderate', 'hard', 'max')),
  estimated_duration integer, -- minutes
  is_completed boolean default false
);

-- Exercises within workouts
create table public.exercises (
  id uuid default gen_random_uuid() primary key,
  workout_id uuid references public.workouts(id) on delete cascade not null,
  name text not null,
  station text check (station in (
    'Ski Erg', 'Sled Push', 'Sled Pull', 'Burpee Broad Jumps',
    'Rowing', 'Farmers Carry', 'Sandbag Lunges', 'Wall Balls'
  )),
  sets integer,
  reps integer,
  weight text,
  rest_seconds integer,
  duration_seconds integer,
  distance_meters integer,
  notes text,
  "order" integer not null default 0
);

-- Workout logs (completed workouts)
create table public.workout_logs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  workout_id uuid references public.workouts(id) on delete set null,
  completed_at timestamptz default now(),
  perceived_effort integer check (perceived_effort between 1 and 10),
  duration_seconds integer,
  notes text
);

-- Race results
create table public.race_results (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  race_name text not null,
  race_date date not null,
  total_time integer not null, -- seconds
  station_times jsonb not null default '[]',
  created_at timestamptz default now()
);

-- Indexes
create index idx_training_plans_user on public.training_plans(user_id);
create index idx_plan_weeks_plan on public.plan_weeks(plan_id);
create index idx_workouts_plan_week on public.workouts(plan_week_id);
create index idx_exercises_workout on public.exercises(workout_id);
create index idx_workout_logs_user on public.workout_logs(user_id);
create index idx_race_results_user on public.race_results(user_id);

-- Row-Level Security
alter table public.profiles enable row level security;
alter table public.training_plans enable row level security;
alter table public.plan_weeks enable row level security;
alter table public.workouts enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_logs enable row level security;
alter table public.race_results enable row level security;

-- Policies: users can only access their own data
create policy "Users can read own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

create policy "Users can read own plans" on public.training_plans
  for select using (auth.uid() = user_id);
create policy "Users can insert own plans" on public.training_plans
  for insert with check (auth.uid() = user_id);

create policy "Users can read own plan weeks" on public.plan_weeks
  for select using (
    plan_id in (select id from public.training_plans where user_id = auth.uid())
  );

create policy "Users can read own workouts" on public.workouts
  for select using (
    plan_week_id in (
      select pw.id from public.plan_weeks pw
      join public.training_plans tp on tp.id = pw.plan_id
      where tp.user_id = auth.uid()
    )
  );

create policy "Users can read own exercises" on public.exercises
  for select using (
    workout_id in (
      select w.id from public.workouts w
      join public.plan_weeks pw on pw.id = w.plan_week_id
      join public.training_plans tp on tp.id = pw.plan_id
      where tp.user_id = auth.uid()
    )
  );

create policy "Users can read own logs" on public.workout_logs
  for select using (auth.uid() = user_id);
create policy "Users can insert own logs" on public.workout_logs
  for insert with check (auth.uid() = user_id);

create policy "Users can read own race results" on public.race_results
  for select using (auth.uid() = user_id);
create policy "Users can insert own race results" on public.race_results
  for insert with check (auth.uid() = user_id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
