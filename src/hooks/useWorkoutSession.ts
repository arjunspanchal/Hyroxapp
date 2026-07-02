import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../lib/api';
import type { Workout, Exercise } from '../types';

// Local session draft: everything the athlete has typed/timed, persisted so
// an app kill / OS eviction mid-workout can't destroy the session. Cleared
// when they finish. 24h TTL — an abandoned draft from last week shouldn't
// resurrect into a new attempt at the same workout.
const draftKey = (workoutId: string) => `arcus:sessionDraft:${workoutId}`;
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

interface SessionDraft {
  savedAt: number;
  cardStates: Record<string, CardState>;
  logIdsByExercise: Record<string, string[]>;
}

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
  // Server log ids per exercise. Replace-on-save semantics: re-saving an
  // exercise replaces its id set (the server deletes the old unlinked rows),
  // so the flat list handed to /complete never contains dead ids.
  const [logIdsByExercise, setLogIdsByExercise] = useState<Record<string, string[]>>({});
  const [cardStates, setCardStates] = useState<Record<string, CardState>>({});
  const [loggedExerciseIds, setLoggedExerciseIds] = useState<Set<string>>(new Set());
  // Draft persistence only starts after the restore attempt has completed,
  // otherwise the debounced writer could clobber an existing draft with the
  // freshly-seeded empty state.
  const draftReady = useRef(false);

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

      // Restore an in-progress draft (app was killed / backgrounded away
      // mid-session). Only exercises that still exist in the plan are
      // restored; anything logged regains its checkmark.
      try {
        const raw = await AsyncStorage.getItem(draftKey(workoutId));
        if (raw) {
          const draft = JSON.parse(raw) as SessionDraft;
          if (draft?.savedAt && Date.now() - draft.savedAt < DRAFT_TTL_MS && draft.cardStates) {
            for (const exId of Object.keys(seeded)) {
              if (draft.cardStates[exId]) {
                seeded[exId] = { ...seeded[exId], ...draft.cardStates[exId] };
              }
            }
            if (draft.logIdsByExercise) setLogIdsByExercise(draft.logIdsByExercise);
            setLoggedExerciseIds(
              new Set(Object.keys(seeded).filter((exId) => seeded[exId].loggedAt))
            );
          }
        }
      } catch {
        /* corrupt draft — start clean */
      }

      setCardStates(seeded);
      draftReady.current = true;
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [workoutId]);

  // Debounced draft writer — every input keystroke lands here, so batch
  // writes at 800ms. Cheap: a few KB of JSON.
  useEffect(() => {
    if (!workoutId || !draftReady.current) return;
    const t = setTimeout(() => {
      const draft: SessionDraft = { savedAt: Date.now(), cardStates, logIdsByExercise };
      AsyncStorage.setItem(draftKey(workoutId), JSON.stringify(draft)).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [workoutId, cardStates, logIdsByExercise]);

  const clearDraft = useCallback(() => {
    if (workoutId) AsyncStorage.removeItem(draftKey(workoutId)).catch(() => {});
  }, [workoutId]);

  const setLogIdsForExercise = useCallback((exerciseId: string, ids: string[]) => {
    setLogIdsByExercise((prev) => ({ ...prev, [exerciseId]: ids }));
  }, []);

  const exerciseLogIds = useMemo(
    () => Object.values(logIdsByExercise).flat(),
    [logIdsByExercise]
  );

  useEffect(() => {
    fetchWorkout();
  }, [fetchWorkout]);

  const setCardState = useCallback(
    (exerciseId: string, value: CardState | ((current: CardState) => CardState)) => {
      setCardStates((prev) => applyCardStateUpdate(prev, exerciseId, value));
    },
    []
  );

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
    setLogIdsForExercise,
    clearDraft,
    loggedExerciseIds,
    markExerciseLogged,
    totalExercises,
    loggedCount,
    allLogged,
    refetch: fetchWorkout,
  };
}
