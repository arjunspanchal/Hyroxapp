/**
 * Render-time pace-target annotation. Pure function.
 *
 * Converts a 5K time on the user's profile into per-km pace zones, then
 * picks the appropriate zone for a workout's intensity_zone and renders a
 * formatted range like "5:18–5:30 /km".
 *
 * INVARIANT: display-only. Nothing is mutated, nothing is persisted. The
 * founder-authored plan content is the source of truth; this layer just
 * decorates run exercises with a pace target so the user can see what
 * effort they're aiming for.
 *
 * Returns null when:
 *   - profile has no five_k_seconds
 *   - the exercise isn't a run (has a station, or has no distance_meters)
 *   - the workout intensity is 'recovery' (we don't prescribe pace for active recovery)
 *
 * Ported from server/src/lib/pace-calculator.ts (now deleted in PR 5).
 * The rangeText format respects the user's units preference (metric vs
 * imperial — wired in PR 8.5). All math stays in seconds-per-km internally;
 * only the formatted string switches.
 */

import { formatPaceRange, type UnitsPreference } from '../units';

export type PaceZone = 'recovery' | 'easy' | 'tempo' | 'threshold' | 'interval';

export interface PaceAnnotation {
  zone: PaceZone;
  rangeText: string; // e.g., "5:18–5:30 /km"
  perKmSeconds: number; // canonical center; range is ±10s by default
}

interface PaceZones {
  fiveK: number;
  easy: number;
  tempo: number;
  threshold: number;
  interval: number;
  recovery: number;
}

function paceZonesFromFiveK(fiveKSeconds: number): PaceZones {
  const fiveK = fiveKSeconds / 5; // per km
  return {
    fiveK,
    easy: Math.round(fiveK + 60),
    tempo: Math.round(fiveK + 15),
    threshold: Math.round(fiveK - 5),
    interval: Math.round(fiveK - 15),
    recovery: Math.round(fiveK + 90),
  };
}


/**
 * Pick the pace zone for a workout's intensity_zone. The hint disambiguates
 * the 'hard' / 'max' band — sprint-y exercise names map to 'interval', longer
 * threshold work maps to 'threshold'.
 */
function intensityToZone(
  zone: 'recovery' | 'easy' | 'moderate' | 'hard' | 'max',
  hint?: string | null
): PaceZone {
  if (zone === 'recovery') return 'recovery';
  if (zone === 'easy') return 'easy';
  if (zone === 'moderate') return 'tempo';
  // hard / max — disambiguate by exercise hint
  const h = (hint || '').toLowerCase();
  if (/400m|200m|sprint|vo2/.test(h)) return 'interval';
  if (/5k|time trial/.test(h)) return 'threshold';
  return 'threshold';
}

export interface PaceExerciseInput {
  name: string;
  station: string | null | undefined;
  distance_meters?: number | null;
}

export function paceTargetFor(
  exercise: PaceExerciseInput,
  workoutZone: 'recovery' | 'easy' | 'moderate' | 'hard' | 'max',
  fiveKSeconds: number | null | undefined,
  units: UnitsPreference = 'metric'
): PaceAnnotation | null {
  if (!fiveKSeconds || fiveKSeconds <= 0) return null;
  if (workoutZone === 'recovery') return null;
  // Only run-y exercises: no station + has distance_meters.
  if (exercise.station) return null;
  if (!exercise.distance_meters || exercise.distance_meters <= 0) return null;

  const zone = intensityToZone(workoutZone, exercise.name);
  const zones = paceZonesFromFiveK(fiveKSeconds);
  const perKmSeconds = zones[zone];
  return {
    zone,
    rangeText: formatPaceRange(perKmSeconds, units),
    perKmSeconds,
  };
}
