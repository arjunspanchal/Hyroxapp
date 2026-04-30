// Auto-detection extractors for the workout-completion handler.
//
// Each extractor takes the exercise_logs rows that belong to a single
// exercise within the just-completed workout, and returns the value to
// compare against the user's current PR — or null if no value can be
// derived (e.g., user didn't log a duration, or extractor isn't
// implemented).
//
// v1 SCOPE: only time-based PRs (running + station, 11 of 16). All 11
// share the same extraction (max actual_duration_seconds across the
// linked logs — typically a single set, but max is safe). Strength
// slugs (5 of 16) are scope-cut and return null until the
// actual_weight_kg numeric column lands.

export interface ExerciseLogLike {
  id: string;
  set_number: number | null;
  actual_reps: number | null;
  actual_duration_seconds: number | null;
  actual_distance_meters: number | null;
  actual_weight: string | null;
}

export type Extractor = (logs: ExerciseLogLike[]) => {
  value: number;
  source_ref_id: string;
} | null;

// Helper: pick the earliest log that has a non-null
// actual_duration_seconds, return its value + id. If multiple logs
// (multi-set), pick the lowest duration since better_when='lower' for
// every time-based PR.
function bestDuration(logs: ExerciseLogLike[]): { value: number; source_ref_id: string } | null {
  let best: { value: number; source_ref_id: string } | null = null;
  for (const log of logs) {
    if (log.actual_duration_seconds == null || log.actual_duration_seconds <= 0) continue;
    if (best === null || log.actual_duration_seconds < best.value) {
      best = { value: log.actual_duration_seconds, source_ref_id: log.id };
    }
  }
  return best;
}

// All 11 time-based extractors share the same logic. The map is still
// per-slug so the dispatch is explicit and adding a future per-slug
// quirk (e.g., minimum-distance gate) is a one-line change.
const TIME_BASED: Extractor = bestDuration;

// Strength extractors return null in v1 — auto-detection is scope-cut.
// Tracker: "[infra] Normalize exercise_logs.actual_weight to
// actual_weight_kg numeric column" — once that lands, these return real
// extractors.
const NOT_IMPLEMENTED: Extractor = () => null;

export const EXTRACTORS: Record<string, Extractor> = {
  // Running (3)
  '1km_run': TIME_BASED,
  '5km_run': TIME_BASED,
  '10km_run': TIME_BASED,
  // Station (8)
  skierg_1000m: TIME_BASED,
  sled_push_lane: TIME_BASED,
  sled_pull_lane: TIME_BASED,
  burpee_bj_80m: TIME_BASED,
  rowing_1000m: TIME_BASED,
  farmers_lane: TIME_BASED,
  sandbag_lunges_lane: TIME_BASED,
  wall_balls_for_time: TIME_BASED,
  // Strength (5) — scope-cut for v1
  back_squat_1rm: NOT_IMPLEMENTED,
  deadlift_1rm: NOT_IMPLEMENTED,
  bench_press_1rm: NOT_IMPLEMENTED,
  pullups_max_reps: NOT_IMPLEMENTED,
  plank_max_time: NOT_IMPLEMENTED,
};
