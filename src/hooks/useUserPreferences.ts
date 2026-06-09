import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

/**
 * Lightweight key/value preferences stored on auth.users.user_metadata.
 *
 * Why not profiles table? user_metadata is a JSON blob that supabase-js
 * exposes via supabase.auth.updateUser({ data: {...} }) — no migration
 * needed when we add a new boolean. Profiles is for typed columns where
 * we query / sort / aggregate. For per-user app preferences (toggles,
 * one-time-dismisses, run-tracker integration flags) the metadata blob
 * is cheaper to evolve.
 *
 * INVARIANTS:
 *   - All fields optional; absent === false/null.
 *   - updates merge non-destructively (Supabase patches the JSON blob).
 *
 * v1 keys:
 *   - uses_runna: boolean — user manages their runs in Runna (or any
 *     external running app). When true, the workout-session UI swaps to
 *     a "log this run as done" placeholder on run-type workouts.
 *   - external_run_tracker: 'runna' | 'strava' | 'garmin' | 'other' | null
 *     Surfaces in copy ("logged via Runna", "logged via Strava").
 *   - has_seen_pr_library: boolean — one-time tour dismiss flag for the
 *     Activities tab's Personal Records section.
 */

export interface UpcomingRace {
  id: string;             // client-generated uuid
  name: string;
  date: string;           // ISO YYYY-MM-DD
  city?: string | null;
  division?: 'Open' | 'Pro' | 'Doubles' | 'Relay' | null;
  // Race role: 'primary' means active plan is anchored to it; only
  // one race may be primary at a time. Others are 'upcoming'.
  role?: 'primary' | 'upcoming';
}

export interface UserPreferences {
  uses_runna?: boolean;
  external_run_tracker?: 'runna' | 'strava' | 'garmin' | 'other' | null;
  has_seen_pr_library?: boolean;
  upcoming_races?: UpcomingRace[];
}

export function useUserPreferences() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<UserPreferences>({});
  const [loading, setLoading] = useState<boolean>(true);

  // Pull preferences out of the auth user metadata on auth change.
  useEffect(() => {
    if (!user) {
      setPrefs({});
      setLoading(false);
      return;
    }
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const races = Array.isArray(meta.upcoming_races)
      ? (meta.upcoming_races as UpcomingRace[]).filter(
          (r) => r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.date === 'string'
        )
      : [];
    setPrefs({
      uses_runna: typeof meta.uses_runna === 'boolean' ? meta.uses_runna : undefined,
      external_run_tracker:
        meta.external_run_tracker === 'runna' ||
        meta.external_run_tracker === 'strava' ||
        meta.external_run_tracker === 'garmin' ||
        meta.external_run_tracker === 'other'
          ? meta.external_run_tracker
          : undefined,
      has_seen_pr_library:
        typeof meta.has_seen_pr_library === 'boolean' ? meta.has_seen_pr_library : undefined,
      upcoming_races: races,
    });
    setLoading(false);
  }, [user]);

  /**
   * Merge-patch user_metadata. Returns the resulting preferences.
   *
   * NOTE: supabase.auth.updateUser({ data: {...} }) replaces the WHOLE
   * data blob, so we explicitly merge with existing metadata to avoid
   * clobbering keys we don't touch.
   */
  const update = useCallback(
    async (patch: Partial<UserPreferences>): Promise<UserPreferences> => {
      const existing = (user?.user_metadata ?? {}) as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...existing, ...patch };
      const { data, error } = await supabase.auth.updateUser({ data: merged });
      if (error) throw error;
      const fresh = (data.user?.user_metadata ?? {}) as Partial<UserPreferences>;
      setPrefs((prev) => ({ ...prev, ...fresh }));
      return fresh;
    },
    [user]
  );

  return { prefs, loading, update };
}
