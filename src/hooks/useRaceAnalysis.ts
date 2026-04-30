import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import type { RaceWithAnalysis } from '../types';

export function useRaceAnalysis() {
  const [data, setData] = useState<RaceWithAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLatest = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.get<RaceWithAnalysis>('/api/races/latest');
      setData(result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLatest();
  }, [fetchLatest]);

  return {
    race: data?.race || null,
    analysis: data?.analysis || [],
    loading,
    error,
    refresh: fetchLatest,
  };
}
