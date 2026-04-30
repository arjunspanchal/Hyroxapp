-- 013_pr_attempt_in_published_plans.sql
-- Wrapped in BEGIN/COMMIT for atomic apply (the DO block is already
-- atomic; outer transaction guards a future second-statement edit).
begin;

-- Content amendment: tag PR-attempt exercises in intermediate-open v1.
-- No schema change. Mutates published_plans.content jsonb in place
-- (per locked decision — pr_attempt is metadata, not content revision.
-- A trainer-co-signed v2 will be a fresh authored plan with version bump,
-- not "v1 + tags").
--
-- ── TAGGING DECISIONS (v1 content audit) ───────────────────────────────
-- The spec proposed tagging: W3 5K time trial, W6 1RM test, W9 simulation,
-- W11 simulation, max-reps wall ball test. After auditing the actual
-- intermediate-open v1 content (007_published_plans.sql), only ONE of
-- those moments exists honestly:
--
--   Tagged: W11 D4 "Full Hyrox Simulation #2" — 8 station exercises.
--           Description: "Final full simulation. Dial in target race time."
--           This is a genuine PR-attempt moment.
--
--   Skipped: W3 D2 "Intervals — 5K pace" — interval session (6×400m AT
--           5K pace), not a continuous 5K time trial. Tagging the
--           interval header as 5km_run would generate false positives.
--
--   Skipped: W6 D1 "Strength B — Heavy" — 5×5 @ 75% 1RM loading work,
--           not a 1RM test. Strength auto-detection is also scope-cut
--           for v1 (manual entry only until actual_weight_kg lands).
--
--   Skipped: W9 D4 "Full Hyrox Simulation #1" — content explicitly
--           reads "Don't go for PR — get the experience." Tagging
--           would contradict founder intent.
--
--   Skipped: max-reps wall ball test — not present in v1 content.
--
-- W11 D4 exercise → slug map (matching seeded definition slugs in 012):
--   order=1 Ski Erg 1k          → skierg_1000m
--   order=2 Sled Push 50m       → sled_push_lane
--   order=3 Sled Pull 50m       → sled_pull_lane
--   order=4 Burpee Broad Jumps  → burpee_bj_80m
--   order=5 Row 1k              → rowing_1000m
--   order=6 Farmers Carry 200m  → farmers_lane
--   order=7 Sandbag Lunges 100m → sandbag_lunges_lane
--   order=8 Wall Balls 100      → wall_balls_for_time
--
-- The continuous-run exercise at order=0 ("Run 1km" sets=8) is NOT
-- tagged — it's reps of 1km, not a single 1km PR attempt.

do $$
declare
  v_id      uuid;
  v_content jsonb;
  v_w11_idx int;
  v_d4_idx  int;
  r record;
  v_tags constant jsonb := jsonb_build_object(
    '1', 'skierg_1000m',
    '2', 'sled_push_lane',
    '3', 'sled_pull_lane',
    '4', 'burpee_bj_80m',
    '5', 'rowing_1000m',
    '6', 'farmers_lane',
    '7', 'sandbag_lunges_lane',
    '8', 'wall_balls_for_time'
  );
begin
  select id, content into v_id, v_content
    from public.published_plans
   where slug = 'intermediate-open' and version = 1;

  if v_id is null then
    raise exception 'intermediate-open v1 not found' using errcode = 'P0002';
  end if;

  -- Find array indices for week_number=11 and day_number=4. We walk
  -- explicitly (rather than hardcoding positions) so re-runs after
  -- content edits stay correct.
  select (idx - 1)::int into v_w11_idx
    from jsonb_array_elements(v_content->'weeks') with ordinality as t(week, idx)
   where (week->>'week_number')::int = 11;

  select (idx - 1)::int into v_d4_idx
    from jsonb_array_elements(v_content->'weeks'->v_w11_idx->'workouts')
         with ordinality as t(workout, idx)
   where (workout->>'day_number')::int = 4;

  if v_w11_idx is null or v_d4_idx is null then
    raise exception 'W11 D4 not found in intermediate-open v1' using errcode = 'P0002';
  end if;

  -- Tag each station exercise by its "order" value.
  for r in
    select (idx - 1)::int as ex_idx, ex
      from jsonb_array_elements(
             v_content->'weeks'->v_w11_idx->'workouts'->v_d4_idx->'exercises'
           ) with ordinality as t(ex, idx)
  loop
    if v_tags ? (r.ex->>'order') then
      v_content := jsonb_set(
        v_content,
        array['weeks', v_w11_idx::text, 'workouts', v_d4_idx::text,
              'exercises', r.ex_idx::text, 'pr_attempt'],
        to_jsonb(v_tags->>(r.ex->>'order'))
      );
    end if;
  end loop;

  update public.published_plans
     set content = v_content
   where id = v_id;
end;
$$;

commit;
