import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import type { Workout, Exercise } from '../types';

type WorkoutWithExercises = Workout & { exercises: Exercise[] };

// ─── Per-card state ─────────────────────────────────────────────────────
// Refinement (a) [PR 7 contract]: updates to one exercise's card state must
// NOT change the reference identity of any other key in the record. The
// invariant is verified by /tmp/pr1-smoke/smoke_pr7.mjs against the pure
// `applyCardStateUpdate` reducer below.

export interface SetInput {
  reps: string;
  weight: string;
  done?: boolean;
}

export interface CardState {
  setInputs: SetInput[];
  actualDuration: string;
  actualDistance: string;
  // Total load actually carried (kg) for loaded stations — farmers carry,
  // sandbag, sleds. Excludes bodyweight. Empty for unloaded work.
  actualLoad: string;
  notes: string;
  // Per-exercise effort (RPE 1–10) chosen on the effort slider. null until set.
  rpe: number | null;
  // Cardio stopwatch — refinement: keep-running-on-tap-away.
  // cardioStartedAt is the wall-clock origin; elapsed is computed from now()
  // when the user reopens the timer view, so leaving the screen doesn't pause.
  cardioStartedAt: number | null;
  cardioElapsed: number; // seconds frozen at last pause; used as offset on resume
  cardioRunning: boolean;
  loggedAt: string | null; // ISO when persisted, null otherwise
}

export function defaultCardState(): CardState {
  return {
    setInputs: [],
    actualDuration: '',
    actualDistance: '',
    actualLoad: '',
    notes: '',
    rpe: null,
    cardioStartedAt: null,
    cardioElapsed: 0,
    cardioRunning: false,
    loggedAt: null,
  };
}

/**
 * Pure reducer. Single source of truth for card-state updates. Extracted so
 * the immutability invariant can be unit-tested without React.
 */
export function applyCardStateUpdate(
  prev: Record<string, CardState>,
  exerciseId: string,
  next: CardState | ((current: CardState) => CardState)
): Record<string, CardState> {
  const current = prev[exerciseId] ?? defaultCardState();
  const updated = typeof next === 'function' ? next(current) : next;
  return { ...prev, [exerciseId]: updated };
}

// ─── Hook ───────────────────────────────────────────────────────────────

export function useWorkoutSession(workoutId: string | null) {
  const [workout, setWorkout] = useState<WorkoutWithExercises | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exerciseLogIds, setExerciseLogIds] = useState<string[]>([]);
  const [cardStates, setCardStates] = useState<Record<string, CardState>>({});
  const [loggedExerciseIds, setLoggedExerciseIds] = useState<Set<string>>(new Set());

  const fetchWorkout = useCallback(async () => {
    if (!workoutId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<{ workout: WorkoutWithExercises }>(
        `/api/workouts/${workoutId}`
      );
      setWorkout(data.workout);
      // Seed cardStates with defaults for each exercise (preserves identity
      // baseline; later updates create new sibling refs only).
      const seeded: Record<string, CardState> = {};
      for (const ex of data.workout.exercises) {
        // Reps-based work (incl. stationed wall balls / burpees) logs per-set
        // reps+weight, so seed one row per prescribed set. Mirrors
        // getExerciseInputMode's reps-first rule in workout-session.tsx.
        const isReps = (ex.reps ?? 0) > 0;
        const sets = Math.max(1, ex.sets ?? 1);
        // Pre-FILL reps with the prescribed target (not just a placeholder) so
        // the athlete can hit Save immediately — "I did the prescription" is
        // the common case, and an empty placeholder silently saved nothing.
        const repsDefault = ex.reps ? String(ex.reps) : '';
        seeded[ex.id] = {
          ...defaultCardState(),
          setInputs: isReps
            ? Array.from({ length: sets }, () => ({ reps: repsDefault, weight: '' }))
            : [],
        };
      }
      setCardStates(seeded);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [workoutId]);

  useEffect(() => {
    fetchWorkout();
  }, [fetchWorkout]);

  const setCardState = useCallback(
    (exerciseId: string, value: CardState | ((current: CardState) => CardState)) => {
      setCardStates((prev) => applyCardStateUpdate(prev, exerciseId, value));
    },
    []
  );

  const addExerciseLogId = useCallback((id: string) => {
    setExerciseLogIds((prev) => [...prev, id]);
  }, []);

  const markExerciseLogged = useCallback((exerciseId: string) => {
    setLoggedExerciseIds((prev) => {
      if (prev.has(exerciseId)) return prev;
      const next = new Set(prev);
      next.add(exerciseId);
      return next;
    });
  }, []);

  // Derived
  const totalExercises = workout?.exercises.length ?? 0;
  const loggedCount = loggedExerciseIds.size;
  const allLogged = workout != null && loggedCount >= totalExercises && totalExercises > 0;

  return {
    workout,
    loading,
    error,
    exerciseLogIds,
    cardStates,
    setCardState,
    addExerciseLogId,
    loggedExerciseIds,
    markExerciseLogged,
    totalExercises,
    loggedCount,
    allLogged,
    refetch: fetchWorkout,
  };
}
