-- 007_published_plans.sql
-- Founder-authored, versioned training plans. Source of truth for the
-- "load and assign a published plan" flow that replaces the algorithmic
-- /api/plans/generate stack.
--
-- Content is stored as a single jsonb column (the entire 12-week structure)
-- rather than mirroring the four user-side tables (training_plans, plan_weeks,
-- workouts, exercises). Reasons:
--   * Editing/versioning a plan = one row update, not a fan-out across 4 tables.
--   * A new plan version = one new row, with content reviewed as a single diff.
--   * The user-side tables stay normalized for query performance — the assign
--     endpoint walks the jsonb once on assignment and writes normalized rows.
-- Constraints inside the jsonb (station enum, sensible reps/weights) are
-- enforced at write time by code review, not the database. The user-side rows
-- still enforce the existing CHECK constraints when assignment expands them.

create table if not exists public.published_plans (
  id              uuid default gen_random_uuid() primary key,
  slug            text not null,
  version         int  not null check (version > 0),
  tier            text not null check (tier in ('beginner','intermediate','competitive')),
  division        text not null check (division in ('Open','Pro','Doubles','Relay')),
  total_weeks     int  not null check (total_weeks > 0),
  status          text not null default 'draft' check (status in ('draft','published','archived')),
  internal_notes  text,
  content         jsonb not null,
  created_at      timestamptz default now(),
  unique (slug, version)
);

create index if not exists idx_published_plans_slug_status
  on public.published_plans(slug, status);

-- Published plans are shared content. Any authenticated user can read any
-- published row (the assign endpoint needs this to copy content into the
-- user's own tables). Writes are admin-only via the service role and have
-- no row-level policy here.
alter table public.published_plans enable row level security;

drop policy if exists "published_plans_read_authenticated" on public.published_plans;
create policy "published_plans_read_authenticated" on public.published_plans
  for select to authenticated using (status = 'published');

drop policy if exists "published_plans_read_anon" on public.published_plans;
create policy "published_plans_read_anon" on public.published_plans
  for select to anon using (status = 'published');

-- ─── Seed: Intermediate / Open, version 1 ────────────────────────────────
-- DRAFT — pre-trainer-review. This is a placeholder authored to unblock the
-- loader cutover. When trainer-reviewed content lands, it goes in as
-- version=2 (new row, same slug) and the client assign call bumps the
-- version. This row is left in place for rollback.
--
-- Structure: 12 weeks, 4 sessions/week (Mon strength, Tue run, Thu hybrid,
-- Sat long run). Phases: foundation (1-4), build (5-8), peak (9-11),
-- taper (12). Day numbers follow the existing workouts.day_number convention
-- (1 = Monday … 7 = Sunday).

insert into public.published_plans (slug, version, tier, division, total_weeks, status, internal_notes, content)
values (
  'intermediate-open',
  1,
  'intermediate',
  'Open',
  12,
  'published',
  'DRAFT v1 — authored by Claude pre-trainer-review to unblock the /api/plans/assign cutover. Trainer-reviewed plan ships as v2.',
  $json$
{
  "weeks": [
    {
      "week_number": 1,
      "phase": "foundation",
      "focus_areas": ["movement quality", "aerobic base"],
      "description": "Foundation week 1. Establish baseline; prioritize form over load.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength A — Lower bias",
          "type": "station",
          "intensity_zone": "moderate",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 4, "reps": 6, "weight": "65% 1RM", "rest_seconds": 120, "notes": "Tempo 3-0-1. Form first." },
            { "order": 1, "name": "Romanian Deadlift", "sets": 3, "reps": 8, "weight": "60% 1RM", "rest_seconds": 90 },
            { "order": 2, "name": "DB Bench Press", "sets": 3, "reps": 10, "rest_seconds": 75 },
            { "order": 3, "name": "Pull-up", "sets": 3, "reps": 6, "rest_seconds": 90, "notes": "Band-assisted if needed." }
          ]
        },
        {
          "day_number": 2,
          "title": "Easy Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 35,
          "exercises": [
            { "order": 0, "name": "Easy Run", "distance_meters": 5000, "notes": "Conversational pace. Heart rate Z2." }
          ]
        },
        {
          "day_number": 4,
          "title": "Hybrid Intro — 4 rounds",
          "type": "hybrid",
          "intensity_zone": "moderate",
          "estimated_duration": 50,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 4, "distance_meters": 400, "notes": "Round 1 of 4 below." },
            { "order": 1, "name": "Wall Balls", "station": "Wall Balls", "sets": 4, "reps": 20, "weight": "6 kg / 9 kg" },
            { "order": 2, "name": "Row", "station": "Rowing", "sets": 4, "distance_meters": 250 },
            { "order": 3, "name": "Rest between rounds", "sets": 4, "duration_seconds": 120 }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 50,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 8000, "notes": "Steady Z2. Build aerobic base." }
          ]
        }
      ]
    },
    {
      "week_number": 2,
      "phase": "foundation",
      "focus_areas": ["aerobic base", "station mechanics"],
      "description": "Foundation week 2. Add tempo; introduce sled mechanics.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength B — Upper bias",
          "type": "station",
          "intensity_zone": "moderate",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Front Squat", "sets": 4, "reps": 6, "weight": "60% 1RM", "rest_seconds": 120 },
            { "order": 1, "name": "Barbell Row", "sets": 3, "reps": 8, "rest_seconds": 90 },
            { "order": 2, "name": "Overhead Press", "sets": 3, "reps": 6, "rest_seconds": 90 },
            { "order": 3, "name": "Plank Hold", "sets": 3, "duration_seconds": 45, "rest_seconds": 60 }
          ]
        },
        {
          "day_number": 2,
          "title": "Tempo Run",
          "type": "run",
          "intensity_zone": "moderate",
          "estimated_duration": 40,
          "exercises": [
            { "order": 0, "name": "Warm-up jog", "duration_seconds": 600 },
            { "order": 1, "name": "Tempo Effort", "distance_meters": 4000, "notes": "Comfortably hard. Z3." },
            { "order": 2, "name": "Cool-down jog", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Hybrid — Sled intro",
          "type": "hybrid",
          "intensity_zone": "moderate",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 5, "distance_meters": 500 },
            { "order": 1, "name": "Burpee Broad Jumps", "station": "Burpee Broad Jumps", "sets": 5, "reps": 15 },
            { "order": 2, "name": "Sled Push", "station": "Sled Push", "sets": 5, "distance_meters": 50, "weight": "Light", "notes": "Focus drive angle, not load." }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 60,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 10000 }
          ]
        }
      ]
    },
    {
      "week_number": 3,
      "phase": "foundation",
      "focus_areas": ["capacity", "interval tolerance"],
      "description": "Foundation week 3. Increase intensity; add 5K-pace intervals.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength A — Loading",
          "type": "station",
          "intensity_zone": "hard",
          "estimated_duration": 60,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 4, "reps": 5, "weight": "75% 1RM", "rest_seconds": 150 },
            { "order": 1, "name": "Romanian Deadlift", "sets": 4, "reps": 8, "rest_seconds": 90 },
            { "order": 2, "name": "Pull-up", "sets": 3, "reps": 8, "rest_seconds": 90 },
            { "order": 3, "name": "KB Swing", "sets": 4, "reps": 15, "weight": "24 kg / 16 kg", "rest_seconds": 60 }
          ]
        },
        {
          "day_number": 2,
          "title": "Intervals — 5K pace",
          "type": "run",
          "intensity_zone": "hard",
          "estimated_duration": 45,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 600 },
            { "order": 1, "name": "400m Repeat", "sets": 6, "distance_meters": 400, "notes": "At 5K pace. Recover 90s between reps." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Hybrid — 6 rounds",
          "type": "hybrid",
          "intensity_zone": "hard",
          "estimated_duration": 60,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 6, "distance_meters": 400 },
            { "order": 1, "name": "Sled Pull", "station": "Sled Pull", "sets": 6, "distance_meters": 50 },
            { "order": 2, "name": "Wall Balls", "station": "Wall Balls", "sets": 6, "reps": 20 }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 70,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 12000 }
          ]
        }
      ]
    },
    {
      "week_number": 4,
      "phase": "foundation",
      "focus_areas": ["deload", "active recovery"],
      "description": "Deload week. Reduce volume ~30%; keep movement frequent.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength A — Light",
          "type": "station",
          "intensity_zone": "easy",
          "estimated_duration": 45,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 3, "reps": 5, "weight": "65% 1RM", "rest_seconds": 120, "notes": "Bar speed and form focus." },
            { "order": 1, "name": "Romanian Deadlift", "sets": 3, "reps": 6, "rest_seconds": 90 },
            { "order": 2, "name": "Pull-up", "sets": 3, "reps": 5, "rest_seconds": 90 }
          ]
        },
        {
          "day_number": 2,
          "title": "Easy Run",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 30,
          "exercises": [
            { "order": 0, "name": "Easy Run", "distance_meters": 5000, "notes": "Z1–Z2. Recovery focus." }
          ]
        },
        {
          "day_number": 4,
          "title": "Hybrid — Technique",
          "type": "hybrid",
          "intensity_zone": "moderate",
          "estimated_duration": 45,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 4, "distance_meters": 400 },
            { "order": 1, "name": "Farmers Carry", "station": "Farmers Carry", "sets": 4, "distance_meters": 100, "weight": "24 kg / 16 kg per hand" },
            { "order": 2, "name": "Wall Balls", "station": "Wall Balls", "sets": 4, "reps": 20, "notes": "Tempo and depth — quality reps." }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 50,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 8000 }
          ]
        }
      ]
    },
    {
      "week_number": 5,
      "phase": "build",
      "focus_areas": ["race pace introduction", "hybrid intensity"],
      "description": "Build week 1. Introduce race-pace work and longer hybrid sets.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength A — Heavy",
          "type": "station",
          "intensity_zone": "hard",
          "estimated_duration": 65,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 5, "reps": 5, "weight": "80% 1RM", "rest_seconds": 150 },
            { "order": 1, "name": "Romanian Deadlift", "sets": 4, "reps": 8, "rest_seconds": 90 },
            { "order": 2, "name": "Weighted Pull-up", "sets": 4, "reps": 5, "rest_seconds": 120 },
            { "order": 3, "name": "Walking Lunges", "sets": 3, "reps": 12, "weight": "20 kg / 14 kg DBs", "rest_seconds": 60 }
          ]
        },
        {
          "day_number": 2,
          "title": "Threshold — 4 x 1k",
          "type": "run",
          "intensity_zone": "hard",
          "estimated_duration": 50,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 900 },
            { "order": 1, "name": "1km Repeat", "sets": 4, "distance_meters": 1000, "notes": "Threshold pace. Recover 2 min." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Hybrid — 8 km / 100 wall balls",
          "type": "hybrid",
          "intensity_zone": "hard",
          "estimated_duration": 70,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 8, "distance_meters": 1000, "notes": "Continuous. Wall balls between." },
            { "order": 1, "name": "Wall Balls", "station": "Wall Balls", "sets": 8, "reps": 12, "notes": "12 reps after each 1km. ~100 total." }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 80,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 14000 }
          ]
        }
      ]
    },
    {
      "week_number": 6,
      "phase": "build",
      "focus_areas": ["station capacity", "interval volume"],
      "description": "Build week 2. Push station-specific capacity; cycle the 4 main rotation stations.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength B — Heavy",
          "type": "station",
          "intensity_zone": "hard",
          "estimated_duration": 65,
          "exercises": [
            { "order": 0, "name": "Front Squat", "sets": 5, "reps": 5, "weight": "75% 1RM", "rest_seconds": 150 },
            { "order": 1, "name": "Barbell Row", "sets": 4, "reps": 6, "rest_seconds": 90 },
            { "order": 2, "name": "Overhead Press", "sets": 4, "reps": 5, "rest_seconds": 120 },
            { "order": 3, "name": "Plank Hold", "sets": 3, "duration_seconds": 60, "rest_seconds": 60 }
          ]
        },
        {
          "day_number": 2,
          "title": "Intervals — 8 x 400m",
          "type": "run",
          "intensity_zone": "hard",
          "estimated_duration": 50,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 900 },
            { "order": 1, "name": "400m Repeat", "sets": 8, "distance_meters": 400, "notes": "5K pace. Recover 60s." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Hybrid — Station rotation",
          "type": "hybrid",
          "intensity_zone": "hard",
          "estimated_duration": 75,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 4, "distance_meters": 1000 },
            { "order": 1, "name": "Ski Erg", "station": "Ski Erg", "sets": 1, "distance_meters": 250, "notes": "Round 1 substation." },
            { "order": 2, "name": "Sled Push", "station": "Sled Push", "sets": 1, "distance_meters": 50, "notes": "Round 2 substation." },
            { "order": 3, "name": "Row", "station": "Rowing", "sets": 1, "distance_meters": 250, "notes": "Round 3 substation." },
            { "order": 4, "name": "Burpee Broad Jumps", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 40, "notes": "Round 4 substation." }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 80,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 14000 }
          ]
        }
      ]
    },
    {
      "week_number": 7,
      "phase": "build",
      "focus_areas": ["race-pace volume", "continuous hybrid"],
      "description": "Build week 3. Half-Hyrox simulation: 4 km of run paired with 4 stations.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength A — Heavy",
          "type": "station",
          "intensity_zone": "hard",
          "estimated_duration": 65,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 4, "reps": 5, "weight": "82% 1RM", "rest_seconds": 150 },
            { "order": 1, "name": "Romanian Deadlift", "sets": 4, "reps": 8, "rest_seconds": 90 },
            { "order": 2, "name": "Weighted Pull-up", "sets": 4, "reps": 5, "rest_seconds": 120 },
            { "order": 3, "name": "Sandbag Lunge", "sets": 4, "distance_meters": 20, "weight": "20 kg / 10 kg sandbag", "rest_seconds": 90 }
          ]
        },
        {
          "day_number": 2,
          "title": "Tempo — 8 km",
          "type": "run",
          "intensity_zone": "moderate",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 600 },
            { "order": 1, "name": "Tempo Run", "distance_meters": 8000, "notes": "Sustained Z3. Steady effort." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Half Hyrox Simulation",
          "type": "hybrid",
          "intensity_zone": "hard",
          "estimated_duration": 80,
          "exercises": [
            { "order": 0, "name": "Run 1km", "sets": 4, "distance_meters": 1000, "notes": "Continuous. Station follows each km." },
            { "order": 1, "name": "Ski Erg", "station": "Ski Erg", "sets": 1, "distance_meters": 1000, "notes": "After km 1." },
            { "order": 2, "name": "Sled Push", "station": "Sled Push", "sets": 1, "distance_meters": 50, "notes": "After km 2." },
            { "order": 3, "name": "Sled Pull", "station": "Sled Pull", "sets": 1, "distance_meters": 50, "notes": "After km 3." },
            { "order": 4, "name": "Burpee Broad Jumps", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 80, "notes": "After km 4." }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 90,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 16000 }
          ]
        }
      ]
    },
    {
      "week_number": 8,
      "phase": "build",
      "focus_areas": ["deload", "recovery"],
      "description": "Deload week. Reduce volume ~30% before peak phase.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength A — Light",
          "type": "station",
          "intensity_zone": "easy",
          "estimated_duration": 45,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 3, "reps": 5, "weight": "65% 1RM", "rest_seconds": 120 },
            { "order": 1, "name": "Romanian Deadlift", "sets": 3, "reps": 6, "rest_seconds": 90 },
            { "order": 2, "name": "Pull-up", "sets": 3, "reps": 5, "rest_seconds": 90 }
          ]
        },
        {
          "day_number": 2,
          "title": "Easy Run",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 35,
          "exercises": [
            { "order": 0, "name": "Easy Run", "distance_meters": 6000, "notes": "Recovery pace." }
          ]
        },
        {
          "day_number": 4,
          "title": "Hybrid — Moderate",
          "type": "hybrid",
          "intensity_zone": "moderate",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 6, "distance_meters": 800 },
            { "order": 1, "name": "Wall Balls", "station": "Wall Balls", "sets": 6, "reps": 16, "notes": "~100 total across rounds." },
            { "order": 2, "name": "Farmers Carry", "station": "Farmers Carry", "sets": 1, "distance_meters": 100 }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 60,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 10000 }
          ]
        }
      ]
    },
    {
      "week_number": 9,
      "phase": "peak",
      "focus_areas": ["race simulation", "pacing"],
      "description": "Peak week 1. First full Hyrox simulation. Don't go for PR — get the experience.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength B — Heavy",
          "type": "station",
          "intensity_zone": "hard",
          "estimated_duration": 60,
          "exercises": [
            { "order": 0, "name": "Front Squat", "sets": 4, "reps": 4, "weight": "82% 1RM", "rest_seconds": 150 },
            { "order": 1, "name": "Barbell Row", "sets": 4, "reps": 6, "rest_seconds": 90 },
            { "order": 2, "name": "Overhead Press", "sets": 4, "reps": 5, "rest_seconds": 120 }
          ]
        },
        {
          "day_number": 2,
          "title": "Threshold — 5 x 1k",
          "type": "run",
          "intensity_zone": "hard",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 900 },
            { "order": 1, "name": "1km Repeat", "sets": 5, "distance_meters": 1000, "notes": "Threshold. 90s recovery." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Full Hyrox Simulation #1",
          "type": "hybrid",
          "intensity_zone": "hard",
          "estimated_duration": 110,
          "exercises": [
            { "order": 0, "name": "Run 1km", "sets": 8, "distance_meters": 1000, "notes": "Continuous. Station follows each km." },
            { "order": 1, "name": "Ski Erg 1k", "station": "Ski Erg", "sets": 1, "distance_meters": 1000 },
            { "order": 2, "name": "Sled Push 50m", "station": "Sled Push", "sets": 1, "distance_meters": 50 },
            { "order": 3, "name": "Sled Pull 50m", "station": "Sled Pull", "sets": 1, "distance_meters": 50 },
            { "order": 4, "name": "Burpee Broad Jumps 80m", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 80 },
            { "order": 5, "name": "Row 1k", "station": "Rowing", "sets": 1, "distance_meters": 1000 },
            { "order": 6, "name": "Farmers Carry 200m", "station": "Farmers Carry", "sets": 1, "distance_meters": 200 },
            { "order": 7, "name": "Sandbag Lunges 100m", "station": "Sandbag Lunges", "sets": 1, "distance_meters": 100 },
            { "order": 8, "name": "Wall Balls 100", "station": "Wall Balls", "sets": 1, "reps": 100 }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 80,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 14000 }
          ]
        }
      ]
    },
    {
      "week_number": 10,
      "phase": "peak",
      "focus_areas": ["sharpening", "speed"],
      "description": "Peak week 2. Sharpen. Heavier strength, faster intervals, mini sim.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength A — Top sets",
          "type": "station",
          "intensity_zone": "hard",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 3, "reps": 3, "weight": "87% 1RM", "rest_seconds": 180 },
            { "order": 1, "name": "Romanian Deadlift", "sets": 3, "reps": 5, "rest_seconds": 90 },
            { "order": 2, "name": "Weighted Pull-up", "sets": 3, "reps": 3, "rest_seconds": 120 }
          ]
        },
        {
          "day_number": 2,
          "title": "Intervals — 6 x 600m",
          "type": "run",
          "intensity_zone": "hard",
          "estimated_duration": 50,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 900 },
            { "order": 1, "name": "600m Repeat", "sets": 6, "distance_meters": 600, "notes": "5K pace. 90s recovery." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Mini Hyrox — 4 stations",
          "type": "hybrid",
          "intensity_zone": "hard",
          "estimated_duration": 55,
          "exercises": [
            { "order": 0, "name": "Run 1km", "sets": 4, "distance_meters": 1000 },
            { "order": 1, "name": "Sled Push 50m", "station": "Sled Push", "sets": 1, "distance_meters": 50 },
            { "order": 2, "name": "Burpee Broad Jumps 80m", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 80 },
            { "order": 3, "name": "Row 1k", "station": "Rowing", "sets": 1, "distance_meters": 1000 },
            { "order": 4, "name": "Wall Balls 100", "station": "Wall Balls", "sets": 1, "reps": 100 }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 70,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 12000 }
          ]
        }
      ]
    },
    {
      "week_number": 11,
      "phase": "peak",
      "focus_areas": ["race rehearsal", "target time"],
      "description": "Peak week 3. Final full simulation. Dial in target race time.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Strength B — Light heavy",
          "type": "station",
          "intensity_zone": "moderate",
          "estimated_duration": 50,
          "exercises": [
            { "order": 0, "name": "Front Squat", "sets": 3, "reps": 3, "weight": "78% 1RM", "rest_seconds": 150 },
            { "order": 1, "name": "Overhead Press", "sets": 3, "reps": 3, "rest_seconds": 120 }
          ]
        },
        {
          "day_number": 2,
          "title": "Threshold — Race-pace 1k",
          "type": "run",
          "intensity_zone": "hard",
          "estimated_duration": 45,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 900 },
            { "order": 1, "name": "1km Repeat", "sets": 3, "distance_meters": 1000, "notes": "Race pace. 2 min recovery." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Full Hyrox Simulation #2",
          "type": "hybrid",
          "intensity_zone": "max",
          "estimated_duration": 100,
          "exercises": [
            { "order": 0, "name": "Run 1km", "sets": 8, "distance_meters": 1000, "notes": "Target race pace. Continuous." },
            { "order": 1, "name": "Ski Erg 1k", "station": "Ski Erg", "sets": 1, "distance_meters": 1000 },
            { "order": 2, "name": "Sled Push 50m", "station": "Sled Push", "sets": 1, "distance_meters": 50 },
            { "order": 3, "name": "Sled Pull 50m", "station": "Sled Pull", "sets": 1, "distance_meters": 50 },
            { "order": 4, "name": "Burpee Broad Jumps 80m", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 80 },
            { "order": 5, "name": "Row 1k", "station": "Rowing", "sets": 1, "distance_meters": 1000 },
            { "order": 6, "name": "Farmers Carry 200m", "station": "Farmers Carry", "sets": 1, "distance_meters": 200 },
            { "order": 7, "name": "Sandbag Lunges 100m", "station": "Sandbag Lunges", "sets": 1, "distance_meters": 100 },
            { "order": 8, "name": "Wall Balls 100", "station": "Wall Balls", "sets": 1, "reps": 100 }
          ]
        },
        {
          "day_number": 6,
          "title": "Long Run — Z2",
          "type": "run",
          "intensity_zone": "easy",
          "estimated_duration": 60,
          "exercises": [
            { "order": 0, "name": "Long Run", "distance_meters": 10000 }
          ]
        }
      ]
    },
    {
      "week_number": 12,
      "phase": "taper",
      "focus_areas": ["taper", "race prep"],
      "description": "Race week. Volume down ~50%. Stay sharp, not tired.",
      "workouts": [
        {
          "day_number": 1,
          "title": "Activation — Light",
          "type": "station",
          "intensity_zone": "easy",
          "estimated_duration": 35,
          "exercises": [
            { "order": 0, "name": "Back Squat", "sets": 3, "reps": 3, "weight": "60% 1RM", "rest_seconds": 90, "notes": "Bar speed only. No grinding." },
            { "order": 1, "name": "Row", "station": "Rowing", "sets": 1, "distance_meters": 500, "notes": "Easy pace." },
            { "order": 2, "name": "Wall Balls", "station": "Wall Balls", "sets": 1, "reps": 20, "notes": "Quality reps." }
          ]
        },
        {
          "day_number": 2,
          "title": "Race-pace primer",
          "type": "run",
          "intensity_zone": "moderate",
          "estimated_duration": 35,
          "exercises": [
            { "order": 0, "name": "Warm-up", "duration_seconds": 600 },
            { "order": 1, "name": "800m Repeat", "sets": 3, "distance_meters": 800, "notes": "Race pace. 90s recovery." },
            { "order": 2, "name": "Cool-down", "duration_seconds": 600 }
          ]
        },
        {
          "day_number": 4,
          "title": "Shakeout — Light hybrid",
          "type": "hybrid",
          "intensity_zone": "easy",
          "estimated_duration": 35,
          "exercises": [
            { "order": 0, "name": "Run", "sets": 2, "distance_meters": 1000, "notes": "Easy pace." },
            { "order": 1, "name": "Wall Balls", "station": "Wall Balls", "sets": 2, "reps": 25 },
            { "order": 2, "name": "Sled Push", "station": "Sled Push", "sets": 1, "distance_meters": 50, "weight": "Light" }
          ]
        },
        {
          "day_number": 6,
          "title": "Race Day — or final shakeout",
          "type": "recovery",
          "intensity_zone": "easy",
          "estimated_duration": 25,
          "exercises": [
            { "order": 0, "name": "Easy Run", "distance_meters": 3000, "notes": "Z1. Race day or pre-race shakeout." }
          ]
        }
      ]
    }
  ]
}
$json$::jsonb
);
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

-- ════════════════════════════════════════════════════════════════════════
-- DEV ARCHIVE — scoped to your user_id only
-- Archives any pre-cutover legacy training_plans rows on your account
-- so the conflict guard doesn't block re-onboarding.
-- ════════════════════════════════════════════════════════════════════════
update public.training_plans
   set status = 'archived'
 where status = 'active'
   and published_plan_id is null
   and user_id = '7a0693f0-f1e5-49b2-b6a2-94464fe6039e';

-- ════════════════════════════════════════════════════════════════════════
-- POSTGREST SCHEMA CACHE RELOAD
-- ════════════════════════════════════════════════════════════════════════
notify pgrst, 'reload schema';
