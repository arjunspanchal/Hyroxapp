import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from '../lib/api';
import type { PRLibrary } from '../types';

/**
 * GET /api/prs — library overview, grouped by category.
 *
 * Refreshes on screen focus so coming back from add/edit/delete shows
 * up-to-date counts and current values without manual refresh callbacks.
 *
 * INVARIANT: server returns exactly 3 categories in order
 * [running, station, strength] with 16 definitions total.
 */
export function usePRs() {
  const [library, setLibrary] = useState<PRLibrary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<PRLibrary>('/api/prs');
      setLibrary(data);
    } catch (e: any) {
      setError(e?.message || 'Failed to load PRs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Re-fetch when the screen using this hook regains focus. Cheap, no
  // global state needed.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return { library, loading, error, refresh: load };
}
