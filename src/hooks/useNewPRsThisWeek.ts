import { useMemo } from 'react';
import { usePRs } from './usePRs';
import type { PRDefinitionOverview } from '../types';

export interface NewPRThisWeek {
  slug: string;
  display_name: string;
  unit: PRDefinitionOverview['unit'];
  value: number;
  achieved_on: string;
}

/**
 * Derived from usePRs: returns up to N=10 recently-auto-detected PRs
 * within the trailing 7 days. Used by the Today screen surface.
 *
 * Filters:
 *   - source = 'workout' (manual entries don't count per locked spec)
 *   - achieved_on within last 7 days (rolling, by client date)
 *
 * Returns highest-recency first. Empty array when there's nothing to
 * celebrate — Today screen hides the surface in that case.
 *
 * NOTE: usePRs surfaces `recent[]` (last 10 records) per definition
 * including source. That gives us enough to filter without an extra
 * endpoint.
 */
export function useNewPRsThisWeek() {
  const { library, loading } = usePRs();

  const newPrs = useMemo<NewPRThisWeek[]>(() => {
    if (!library) return [];
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffIso = cutoff.toISOString().slice(0, 10);

    const collected: NewPRThisWeek[] = [];
    for (const cat of library.categories) {
      for (const def of cat.definitions) {
        for (const r of def.recent) {
          if (r.source !== 'workout') continue;
          if (r.achieved_on < cutoffIso) continue;
          collected.push({
            slug: def.slug,
            display_name: def.display_name,
            unit: def.unit,
            value: r.value,
            achieved_on: r.achieved_on,
          });
        }
      }
    }
    // Sort by date desc (newest first). Cap to a reasonable count for UI.
    collected.sort((a, b) => (a.achieved_on > b.achieved_on ? -1 : a.achieved_on < b.achieved_on ? 1 : 0));
    return collected.slice(0, 10);
  }, [library]);

  return { newPrs, loading, count: newPrs.length };
}
