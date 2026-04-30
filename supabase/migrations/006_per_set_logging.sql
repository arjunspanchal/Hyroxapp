-- 006_per_set_logging.sql
-- Adds set_number so a single exercise can be logged as multiple rows
-- (one per set). Backward-compatible: existing rows default to set 1.

alter table public.exercise_logs
  add column if not exists set_number integer;

update public.exercise_logs
  set set_number = 1
  where set_number is null;

create index if not exists idx_exercise_logs_exercise_set
  on public.exercise_logs(exercise_id, set_number);
