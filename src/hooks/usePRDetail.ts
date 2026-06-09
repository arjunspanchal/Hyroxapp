import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from '../lib/api';
import type { PRHistoryResponse, PRRecord } from '../types';

/**
 * GET /api/prs/:slug — full history for one PR definition.
 *
 * Exposes:
 *   - history: { definition, records }
 *   - loading / error / refresh
 *   - patch(id, payload): PATCH /api/prs/:id (manual-only enforced server-side)
 *   - remove(id): DELETE /api/prs/:id
 *
 * All mutations call refresh() on success so the local state stays
 * consistent with the server (next-best auto-promotion is computed
 * server-side at read time).
 */
export function usePRDetail(slug: string | null | undefined) {
  const [history, setHistory] = useState<PRHistoryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!slug) {
      setHistory(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<PRHistoryResponse>(`/api/prs/${slug}`);
      setHistory(data);
    } catch (e: any) {
      setError(e?.message || 'Failed to load PR history');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const patch = useCallback(
    async (recordId: string, payload: Partial<{ value: number; achieved_on: string; notes: string | null }>) => {
      const r = await api.patch<{ record: PRRecord }>(`/api/prs/${recordId}`, payload);
      await load();
      return r.record;
    },
    [load]
  );

  const remove = useCallback(
    async (recordId: string) => {
      await api.delete(`/api/prs/${recordId}`);
      await load();
    },
    [load]
  );

  return { history, loading, error, refresh: load, patch, remove };
}
