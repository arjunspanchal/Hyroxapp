import { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '../lib/api';
import type { WeekData, Workout, Exercise, TrainingPlan, PlanWeek } from '../types';

type WorkoutWithExercises = Workout & { exercises: Exercise[] };

/**
 * Optional "seed data" passed to goToDate for optimistic cross-week navigation.
 * When provided and the tapped date falls outside the currently-loaded week,
 * the hook synchronously constructs a minimal WeekData from the plan's cached
 * workout summaries (no exercises yet) so the UI updates on the NEXT frame
 * instead of after a 2-3s /api/workouts/week round-trip. A silent background
 * fetch then fills in the actual exercises.
 */
interface GoToDateSeed {
  plan: TrainingPlan & { weeks: PlanWeek[] };
}

interface FetchOpts {
  weekNumber?: number;
  preferredDay?: number;
  /** When true, don't flip the top-level `loading` flag — use `navigating` instead.
   * This keeps the previous week's UI visible while the new week is fetched,
   * avoiding a full-screen "Loading..." takeover. */
  silent?: boolean;
}

export function useWorkout() {
  const [weekData, setWeekData] = useState<WeekData | null>(null);
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(1);
  const [viewedWeekNumber, setViewedWeekNumber] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);

  const fetchWeek = useCallback(async (opts: FetchOpts = {}) => {
    const { weekNumber, preferredDay, silent = false } = opts;
    if (silent) setNavigating(true);
    else setLoading(true);
    setError(null);
    try {
      const qs = weekNumber ? `?week=${weekNumber}` : '';
      const data = await api.get<WeekData>(`/api/workouts/week${qs}`);
      setWeekData(data);
      if (data.week) setViewedWeekNumber(data.week.number);
      // Default selected day to today (on initial load) or the caller's pick
      setSelectedDayNumber(preferredDay ?? data.today_day_number);
    } catch (err: any) {
      setError(err.message);
    } finally {
      if (silent) setNavigating(false);
      else setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWeek();
  }, [fetchWeek]);

  /**
   * Navigate the Today view to a specific ISO date across the full plan.
   * Same-week taps are instant (just selection). Cross-week taps do a
   * silent background fetch — the previous week's UI stays visible until
   * the new data arrives, so there's no full-screen loading flash.
   */
  const goToDate = useCallback(
    (iso: string, seed?: GoToDateSeed) => {
      if (!weekData?.week) return;

      // Parse BOTH dates component-by-component into local midnight.
      // Do NOT use `new Date('YYYY-MM-DD')` — that parses as UTC midnight,
      // which shifts the day when converted to local time in any timezone
      // west of UTC (e.g. '2026-04-20' becomes April 19 in New York).
      const parseLocal = (s: string) => {
        const [yy, mm, dd] = s.split('-').map(Number);
        return new Date(yy, (mm || 1) - 1, dd || 1);
      };
      const toIsoDate = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

      const tapped = parseLocal(iso);
      const viewedMonday = parseLocal(weekData.week.start_date);

      const diffDays = Math.round(
        (tapped.getTime() - viewedMonday.getTime()) / (1000 * 60 * 60 * 24)
      );
      const weekOffset = Math.floor(diffDays / 7);
      const dayOfWeek = ((diffDays % 7) + 7) % 7; // 0..6 (Mon..Sun)
      const targetWeek = weekData.week.number + weekOffset;

      if (targetWeek < 1) return;

      if (targetWeek === weekData.week.number) {
        // Same week — just update selection, no refetch
        setSelectedDayNumber(dayOfWeek + 1);
      } else {
        // Different week. Optimistically seed weekData from the plan's cached
        // summaries so the workout card swaps on the next frame. The silent
        // fetch below then replaces it with full data (including exercises).
        setSelectedDayNumber(dayOfWeek + 1);

        if (seed?.plan) {
          const targetPlanWeek = seed.plan.weeks.find(
            (w) => w.week_number === targetWeek
          );
          if (targetPlanWeek) {
            const planMonday = parseLocal(seed.plan.start_date);
            const weekMonday = new Date(planMonday);
            weekMonday.setDate(planMonday.getDate() + (targetWeek - 1) * 7);
            const weekStartIso = toIsoDate(weekMonday);

            setWeekData((prev) => ({
              week: {
                number: targetWeek,
                total: seed.plan.total_weeks,
                phase: targetPlanWeek.phase,
                start_date: weekStartIso,
              },
              workouts: (targetPlanWeek.workouts || []).map((w) => ({
                // PlanWorkoutSummary is a subset of Workout — fields server
                // would return are filled with safe defaults; exercises empty
                // until the background fetch completes.
                ...(w as unknown as Workout),
                exercises: [] as Exercise[],
              })),
              today_day_number: prev?.today_day_number ?? 1,
            }));
          }
        }

        fetchWeek({
          weekNumber: targetWeek,
          preferredDay: dayOfWeek + 1,
          silent: true,
        });
      }
    },
    [weekData, fetchWeek]
  );

  // Derived state: the workout for the currently selected day (or null = rest day)
  const selectedWorkout = useMemo<WorkoutWithExercises | null>(() => {
    if (!weekData) return null;
    return weekData.workouts.find((w) => w.day_number === selectedDayNumber) || null;
  }, [weekData, selectedDayNumber]);

  const isRestDay = weekData !== null && weekData.week !== null && selectedWorkout === null;
  const hasPlan = weekData !== null && weekData.week !== null;
  const isViewingToday = weekData !== null && selectedDayNumber === weekData.today_day_number;

  // Week progress stats
  const weekStats = useMemo(() => {
    if (!weekData) {
      return { workoutsCompleted: 0, workoutsTotal: 0, minutesCompleted: 0, minutesTotal: 0 };
    }
    const workoutsTotal = weekData.workouts.length;
    const workoutsCompleted = weekData.workouts.filter((w) => w.is_completed).length;
    const minutesTotal = weekData.workouts.reduce((sum, w) => sum + (w.estimated_duration || 0), 0);
    const minutesCompleted = weekData.workouts
      .filter((w) => w.is_completed)
      .reduce((sum, w) => sum + (w.estimated_duration || 0), 0);
    return { workoutsCompleted, workoutsTotal, minutesCompleted, minutesTotal };
  }, [weekData]);

  const completeExercise = useCallback(() => {
    setActiveExerciseIndex((prev) => prev + 1);
  }, []);

  const completeWorkout = useCallback(async (perceivedEffort?: number, notes?: string) => {
    if (!selectedWorkout) return;
    try {
      await api.post(`/api/workouts/${selectedWorkout.id}/complete`, {
        perceived_effort: perceivedEffort,
        notes,
      });
      // Update local state: mark the workout as completed
      setWeekData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          workouts: prev.workouts.map((w) =>
            w.id === selectedWorkout.id ? { ...w, is_completed: true } : w
          ),
        };
      });
    } catch (err: any) {
      setError(err.message);
    }
  }, [selectedWorkout]);

  /**
   * Silent refetch of WHATEVER week the user is currently viewing, keeping
   * their selected day. Used by pull-to-refresh, focus-refetch (returning
   * from a completed session), and post-skip — a bare fetchWeek() would
   * yank the view back to the current week/today.
   */
  const refreshCurrentView = useCallback(() => {
    return fetchWeek({
      weekNumber: viewedWeekNumber ?? undefined,
      preferredDay: selectedDayNumber,
      silent: true,
    });
  }, [fetchWeek, viewedWeekNumber, selectedDayNumber]);

  const assignPlan = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      await api.post('/api/plans/assign', {
        slug: 'intermediate-open',
        version: 1,
      });
      await fetchWeek();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  }, [fetchWeek]);

  return {
    weekData,
    selectedWorkout,
    selectedDayNumber,
    setSelectedDayNumber,
    isRestDay,
    hasPlan,
    isViewingToday,
    weekStats,
    loading,
    navigating,
    error,
    activeExerciseIndex,
    completeExercise,
    completeWorkout,
    assignPlan,
    goToDate,
    refresh: fetchWeek,
    refreshCurrentView,
  };
}
