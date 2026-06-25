import { useCallback, useEffect, useMemo, useState } from 'react';
import * as Linking from 'expo-linking';
import { api } from '../lib/api';

/**
 * Strava connection state + actions.
 *
 * OAuth runs through the system browser (expo-linking only — no native
 * module, so this ships over-the-air):
 *   1. connect() asks the server for a signed authorize URL and opens it.
 *   2. The user approves on strava.com.
 *   3. Strava → server /api/strava/callback (token exchange, stored server-side).
 *   4. Server deep-links back to arcus://strava-callback?status=connected,
 *      which app/strava-callback.tsx handles and routes home.
 *
 * Tokens never touch the client — the server owns them and returns only a
 * sanitized status here.
 */

export interface StravaStatus {
  connected: boolean;
  athlete?: { firstname: string | null; lastname: string | null };
  scope?: string | null;
}

export interface StravaRun {
  id: number;
  name: string;
  distance_meters: number;
  moving_time_seconds: number;
  start_date: string;
  start_date_local: string;
  average_heartrate: number | null;
}

export function useStrava(enabled: boolean = true) {
  const [status, setStatus] = useState<StravaStatus>({ connected: false });
  const [loading, setLoading] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    // Parked: skip the network call entirely when the feature is disabled
    // (Strava API is behind a paid subscription as of June 2026; we keep the
    // integration built but dormant until it's switched on).
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const s = await api.get<StravaStatus>('/api/strava/status');
      setStatus(s);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const connect = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api.get<{ url: string }>('/api/strava/connect-url');
      await Linking.openURL(url);
    } catch (e: any) {
      setError(e.message || 'Could not start Strava connection');
    } finally {
      setBusy(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    setBusy(true);
    try {
      await api.delete('/api/strava/disconnect');
      setStatus({ connected: false });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }, []);

  const fetchRuns = useCallback(async (): Promise<StravaRun[]> => {
    const res = await api.get<{ runs: StravaRun[] }>('/api/strava/activities');
    return res.runs ?? [];
  }, []);

  return { status, loading, busy, error, refresh, connect, disconnect, fetchRuns };
}

/**
 * Recent Strava runs indexed by local calendar date, for the "Covered by
 * Strava" run-day badge. Fetches once when enabled (e.g. Strava connected),
 * and exposes a date → run lookup. The run's start_date_local is already in
 * the athlete's local timezone, so we key on its YYYY-MM-DD prefix and match
 * against the plan day's local date — no UTC conversion that could shift days.
 */
export function useStravaRuns(enabled: boolean) {
  const [runs, setRuns] = useState<StravaRun[]>([]);

  useEffect(() => {
    if (!enabled) {
      setRuns([]);
      return;
    }
    let cancelled = false;
    api
      .get<{ runs: StravaRun[] }>('/api/strava/activities')
      .then((res) => {
        if (!cancelled) setRuns(res.runs ?? []);
      })
      .catch(() => {
        /* dormant/no-connection — leave empty */
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const byDate = useMemo(() => {
    const m = new Map<string, StravaRun>();
    for (const r of runs) {
      const key = (r.start_date_local || r.start_date || '').slice(0, 10);
      if (key && !m.has(key)) m.set(key, r); // first (most recent) run that day wins
    }
    return m;
  }, [runs]);

  const runForDate = useCallback((dateStr: string | null) => (dateStr ? byDate.get(dateStr) ?? null : null), [byDate]);

  return { runForDate, runs };
}
