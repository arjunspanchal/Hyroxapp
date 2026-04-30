import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import type { PersonalBest } from '../types';

export function usePersonalBests() {
  const [bests, setBests] = useState<PersonalBest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ bests: PersonalBest[] }>('/api/exercises/personal-bests');
      setBests(res.bests || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBests();
  }, [fetchBests]);

  return {
    bests,
    loading,
    error,
    refresh: fetchBests,
  };
}
