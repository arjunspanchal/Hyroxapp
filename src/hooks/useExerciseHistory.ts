import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import type { ExerciseHistoryEntry } from '../types';

interface HistoryResponse {
  history: ExerciseHistoryEntry[];
  lastEntry: ExerciseHistoryEntry | null;
}

export function useExerciseHistory(exerciseId: string | null) {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!exerciseId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .get<HistoryResponse>(`/api/exercises/${exerciseId}/history`)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        // Silent failure — history is optional
        console.warn('History fetch failed:', err.message);
        if (!cancelled) setData({ history: [], lastEntry: null });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [exerciseId]);

  return {
    history: data?.history || [],
    lastEntry: data?.lastEntry || null,
    loading,
  };
}
