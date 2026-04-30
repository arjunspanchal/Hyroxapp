/**
 * Render-time workout annotation orchestrator.
 *
 * `annotateWorkout(workout, profile)` returns a NEW workout object whose
 * exercises each carry an optional `annotation` field. The annotation is
 * computed by the two pure helpers in this directory:
 *   - swapForExercise: if profile lacks equipment for a station, suggest a swap
 *   - paceTargetFor:   if profile has a 5K time, render pace target on runs
 *
 * INVARIANTS (verified in /tmp/pr1-smoke/smoke_pr5.mjs):
 *   1. The input `workout` reference is not mutated.
 *   2. The input `exercises` array reference is not mutated.
 *   3. Each input exercise object is not mutated — outputs are fresh objects
 *      via spread, with `annotation` added as a sibling field.
 *   4. The function is deterministic: same (workout, profile) → identical output.
 *   5. No DB writes, no API calls, no Date.now / Math.random.
 *
 * The annotation is a SIBLING field on the output exercise, not a replacement
 * of any input field. Renderers display the original `name`/`station` and read
 * `annotation.swap.altName` / `annotation.paceTarget.rangeText` separately.
 */

import { swapForExercise, type SwapAnnotation } from './equipmentSwap';
import {
  paceTargetFor,
  type PaceAnnotation,
  type PaceExerciseInput,
} from './paceFromRaceTime';
import type { UnitsPreference } from '../units';

export type { SwapAnnotation, PaceAnnotation };

export interface ExerciseAnnotation {
  swap?: SwapAnnotation;
  paceTarget?: PaceAnnotation;
}

interface ExerciseInput extends PaceExerciseInput {
  id: string;
  notes?: string | null;
  // … other fields preserved by spread; we don't enumerate them here.
}

interface WorkoutInput {
  id: string;
  intensity_zone: 'recovery' | 'easy' | 'moderate' | 'hard' | 'max';
  exercises: ExerciseInput[];
}

interface ProfileInput {
  available_equipment: string[] | null | undefined;
  // Pace targets are derived from the user's most recent 5km_run PR
  // (loaded by useProfile from pr_records). The previous source —
  // profiles.five_k_seconds — was dropped in migration 014.
  most_recent_5km_pr_seconds: number | null | undefined;
}

export type AnnotatedExercise<E extends ExerciseInput = ExerciseInput> = E & {
  annotation?: ExerciseAnnotation;
};

export type AnnotatedWorkout<W extends WorkoutInput = WorkoutInput> = Omit<W, 'exercises'> & {
  exercises: AnnotatedExercise<W['exercises'][number]>[];
};

export function annotateWorkout<W extends WorkoutInput>(
  workout: W,
  profile: ProfileInput | null | undefined,
  units: UnitsPreference = 'metric'
): AnnotatedWorkout<W> {
  const availableEquipment = profile?.available_equipment ?? [];
  const fiveKSeconds = profile?.most_recent_5km_pr_seconds ?? null;
  const workoutZone = workout.intensity_zone;

  const exercises = workout.exercises.map((ex) => {
    const swap = swapForExercise(ex.station, availableEquipment) ?? undefined;
    const paceTarget = paceTargetFor(ex, workoutZone, fiveKSeconds, units) ?? undefined;

    if (!swap && !paceTarget) {
      // No annotation applies. Still return a fresh object — the invariant
      // is "output is new, input untouched", and consumers should be able
      // to rely on identity inequality for memoization.
      return { ...ex } as AnnotatedExercise<W['exercises'][number]>;
    }

    const annotation: ExerciseAnnotation = {};
    if (swap) annotation.swap = swap;
    if (paceTarget) annotation.paceTarget = paceTarget;
    return { ...ex, annotation } as AnnotatedExercise<W['exercises'][number]>;
  });

  return { ...workout, exercises };
}

/**
 * Convenience for card-level summaries: how many exercises got a swap?
 * Returns 0 when there are none. Keeps consumers from reaching into the
 * annotation shape themselves.
 */
export function swapCount(workout: AnnotatedWorkout): number {
  return workout.exercises.reduce(
    (n, ex) => (ex.annotation?.swap ? n + 1 : n),
    0
  );
}
