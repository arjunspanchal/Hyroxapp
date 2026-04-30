import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';

export interface Activity {
  id: string;
  workout_id: string | null;
  completed_at: string;
  duration_seconds: number | null;
  perceived_effort: number | null;
  notes: string | null;
  title: string;
  type: string | null;
  intensity_zone: string | null;
}

export function useActivities() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchActivities = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.get<{ activities: Activity[] }>('/api/progress/activities');
      setActivities(result.activities);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  return {
    activities,
    loading,
    error,
    refresh: fetchActivities,
  };
}
