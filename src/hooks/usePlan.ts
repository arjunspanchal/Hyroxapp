import { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '../lib/api';
import type { TrainingPlan, PlanWeek, PlanWorkoutSummary } from '../types';
import type { PlanPhase } from '../lib/constants';

interface PlanResponse {
  plan:
    | (TrainingPlan & {
        weeks: PlanWeek[];
      })
    | null;
}

export interface PhaseSummary {
  phase: PlanPhase;
  name: string; // uppercase display label
  weekStart: number;
  weekEnd: number;
  weekRange: string; // e.g. "1–4" or "12"
  focus_areas: string[];
  description: string;
  isActive: boolean;
  isPast: boolean;
}

const PHASE_ORDER: PlanPhase[] = ['foundation', 'build', 'peak', 'taper'];

export function usePlan() {
  const [plan, setPlan] = useState<(TrainingPlan & { weeks: PlanWeek[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPlan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<PlanResponse>('/api/plans');
      setPlan(data.plan);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  // Compute the "current week" from start_date, NOT from the stale DB column
  const currentWeek = useMemo(() => {
    if (!plan) return 1;
    const startDate = new Date(plan.start_date);
    startDate.setHours(0, 0, 0, 0);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const weeksElapsed = Math.floor(
      (now.getTime() - startDate.getTime()) / (7 * 24 * 60 * 60 * 1000)
    );
    return Math.max(1, Math.min(plan.total_weeks, weeksElapsed + 1));
  }, [plan]);

  // Group weeks by phase and compute the phase summaries
  const phases = useMemo<PhaseSummary[]>(() => {
    if (!plan || !plan.weeks || plan.weeks.length === 0) return [];

    // Group weeks by phase, preserving phase order
    const byPhase = new Map<PlanPhase, PlanWeek[]>();
    for (const week of plan.weeks) {
      const list = byPhase.get(week.phase) || [];
      list.push(week);
      byPhase.set(week.phase, list);
    }

    const summaries: PhaseSummary[] = [];
    for (const phase of PHASE_ORDER) {
      const weeks = byPhase.get(phase);
      if (!weeks || weeks.length === 0) continue;

      // Sort and find start/end week numbers
      weeks.sort((a, b) => a.week_number - b.week_number);
      const weekStart = weeks[0].week_number;
      const weekEnd = weeks[weeks.length - 1].week_number;
      const weekRange = weekStart === weekEnd ? `${weekStart}` : `${weekStart}–${weekEnd}`;

      // First week's focus areas + description represents the phase
      const focus_areas = weeks[0].focus_areas || [];
      const description = weeks[0].description || '';

      const isActive = currentWeek >= weekStart && currentWeek <= weekEnd;
      const isPast = currentWeek > weekEnd;

      summaries.push({
        phase,
        name: phase.toUpperCase(),
        weekStart,
        weekEnd,
        weekRange,
        focus_areas,
        description,
        isActive,
        isPast,
      });
    }

    return summaries;
  }, [plan, currentWeek]);

  // Weeks until race
  const weeksUntilRace = useMemo(() => {
    if (!plan?.race_date) return null;
    const msUntil = new Date(plan.race_date).getTime() - Date.now();
    const weeks = Math.ceil(msUntil / (7 * 24 * 60 * 60 * 1000));
    return Math.max(0, weeks);
  }, [plan]);

  // ─── Plan-edit methods (PR 8: read-only-mostly model) ──────────────
  // The v1 contract: plans are the founder's IP. Users can SWAP two
  // workouts within the same plan_week, or SKIP a workout (locks once the
  // workout's date passes). They cannot add, delete, or move across weeks.
  //
  // Optimistic updates are intentionally minimal here — the server is the
  // source of truth. On any failure we refetch and let the server's state
  // win.

  const swapWorkouts = useCallback(
    async (workoutAId: string, workoutBId: string) => {
      // Optimistic same-week day_number swap
      setPlan((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          weeks: prev.weeks.map((week) => {
            const workouts = week.workouts || [];
            const a = workouts.find((w) => w.id === workoutAId);
            const b = workouts.find((w) => w.id === workoutBId);
            if (!a || !b) return week;
            const swapped: PlanWorkoutSummary[] = workouts
              .map((w) => {
                if (w.id === workoutAId) return { ...w, day_number: b.day_number };
                if (w.id === workoutBId) return { ...w, day_number: a.day_number };
                return w;
              })
              .sort((x, y) => x.day_number - y.day_number);
            return { ...week, workouts: swapped };
          }),
        };
      });

      try {
        await api.post('/api/workouts/swap', {
          workout_a_id: workoutAId,
          workout_b_id: workoutBId,
        });
      } catch (err: any) {
        setError(err.message);
        fetchPlan();
      }
    },
    [fetchPlan]
  );

  const setWorkoutStatus = useCallback(
    async (workoutId: string, status: 'pending' | 'skipped') => {
      try {
        await api.post<unknown>(`/api/workouts/${workoutId}/status`, { status });
        await fetchPlan();
      } catch (err: any) {
        setError(err.message);
      }
    },
    [fetchPlan]
  );

  return {
    plan,
    currentWeek,
    phases,
    weeksUntilRace,
    loading,
    error,
    refresh: fetchPlan,
    swapWorkouts,
    setWorkoutStatus,
  };
}
