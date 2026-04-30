import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UnitsPreference } from '../lib/units';

/**
 * Persisted units preference (metric vs imperial). Stored in AsyncStorage
 * because it's a per-device display-only setting; no need for cross-device
 * sync via the profile in v1. Default: metric.
 *
 * If the toggle gets used by enough users that "set it once across devices"
 * matters, migrate to a profile column. For now AsyncStorage is the
 * minimal-surface persistence layer.
 */

const STORAGE_KEY = '@hyrox/units';
const DEFAULT_UNITS: UnitsPreference = 'metric';

export function useUnits() {
  const [units, setUnitsState] = useState<UnitsPreference>(DEFAULT_UNITS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (cancelled) return;
        if (v === 'metric' || v === 'imperial') setUnitsState(v);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setUnits = useCallback(async (next: UnitsPreference) => {
    setUnitsState(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, next);
    } catch {
      // best-effort; in-memory update already applied
    }
  }, []);

  return { units, setUnits, loaded };
}
