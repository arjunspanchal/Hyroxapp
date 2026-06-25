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
            { "order": 1, "name": "Wall Balls", "station": "Wall Balls", "sets": 4, "reps": 20, "weight": "6 kg / 4 kg" },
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
            { "order": 2, "name": "Sled Push", "station": "Sled Push", "sets": 1, "distance_meters": 50, "weight": "152 kg / 102 kg", "notes": "After km 2." },
            { "order": 3, "name": "Sled Pull", "station": "Sled Pull", "sets": 1, "distance_meters": 50, "weight": "103 kg / 78 kg", "notes": "After km 3." },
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
            { "order": 2, "name": "Sled Push 50m", "station": "Sled Push", "sets": 1, "distance_meters": 50, "weight": "152 kg / 102 kg" },
            { "order": 3, "name": "Sled Pull 50m", "station": "Sled Pull", "sets": 1, "distance_meters": 50, "weight": "103 kg / 78 kg" },
            { "order": 4, "name": "Burpee Broad Jumps 80m", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 80 },
            { "order": 5, "name": "Row 1k", "station": "Rowing", "sets": 1, "distance_meters": 1000 },
            { "order": 6, "name": "Farmers Carry 200m", "station": "Farmers Carry", "sets": 1, "distance_meters": 200 },
            { "order": 7, "name": "Sandbag Lunges 100m", "station": "Sandbag Lunges", "sets": 1, "distance_meters": 100 },
            { "order": 8, "name": "Wall Balls 100", "station": "Wall Balls", "sets": 1, "reps": 100, "weight": "6 kg / 4 kg" }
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
            { "order": 1, "name": "Sled Push 50m", "station": "Sled Push", "sets": 1, "distance_meters": 50, "weight": "152 kg / 102 kg" },
            { "order": 2, "name": "Burpee Broad Jumps 80m", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 80 },
            { "order": 3, "name": "Row 1k", "station": "Rowing", "sets": 1, "distance_meters": 1000 },
            { "order": 4, "name": "Wall Balls 100", "station": "Wall Balls", "sets": 1, "reps": 100, "weight": "6 kg / 4 kg" }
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
            { "order": 2, "name": "Sled Push 50m", "station": "Sled Push", "sets": 1, "distance_meters": 50, "weight": "152 kg / 102 kg" },
            { "order": 3, "name": "Sled Pull 50m", "station": "Sled Pull", "sets": 1, "distance_meters": 50, "weight": "103 kg / 78 kg" },
            { "order": 4, "name": "Burpee Broad Jumps 80m", "station": "Burpee Broad Jumps", "sets": 1, "distance_meters": 80 },
            { "order": 5, "name": "Row 1k", "station": "Rowing", "sets": 1, "distance_meters": 1000 },
            { "order": 6, "name": "Farmers Carry 200m", "station": "Farmers Carry", "sets": 1, "distance_meters": 200 },
            { "order": 7, "name": "Sandbag Lunges 100m", "station": "Sandbag Lunges", "sets": 1, "distance_meters": 100 },
            { "order": 8, "name": "Wall Balls 100", "station": "Wall Balls", "sets": 1, "reps": 100, "weight": "6 kg / 4 kg" }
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
