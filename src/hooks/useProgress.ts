import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';

export interface ProgressStats {
  totalWorkouts: number;
  currentStreak: number;
  longestStreak: number;
  thisWeekCompleted: number;
  thisWeekTarget: number;
  currentWeekNumber: number;
  weeklyVolume: { day: string; count: number }[];
}

export function useProgress() {
  const [stats, setStats] = useState<ProgressStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.get<ProgressStats>('/api/progress/stats');
      setStats(result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return {
    stats,
    loading,
    error,
    refresh: fetchStats,
  };
}
