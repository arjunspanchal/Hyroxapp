-- HYROX App — Exercise Logs Migration
-- Stores what users actually did for each exercise in a workout session.
-- `workout_log_id` is nullable because exercises are logged incrementally
-- as the user progresses, then linked to the final workout_log at session completion.
-- Run this in the Supabase SQL Editor.

create table public.exercise_logs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  workout_log_id uuid references public.workout_logs(id) on delete set null,
  exercise_id uuid references public.exercises(id) on delete set null,
  actual_sets integer,
  actual_reps integer,
  actual_weight text,
  actual_duration_seconds integer,
  actual_distance_meters integer,
  notes text,
  created_at timestamptz default now()
);

create index idx_exercise_logs_user on public.exercise_logs(user_id);
create index idx_exercise_logs_workout_log on public.exercise_logs(workout_log_id);
create index idx_exercise_logs_exercise on public.exercise_logs(exercise_id);

alter table public.exercise_logs enable row level security;

create policy "Users can read own exercise logs"
  on public.exercise_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own exercise logs"
  on public.exercise_logs for insert
  with check (auth.uid() = user_id);

create policy "Users can update own exercise logs"
  on public.exercise_logs for update
  using (auth.uid() = user_id);

create policy "Users can delete own exercise logs"
  on public.exercise_logs for delete
  using (auth.uid() = user_id);
