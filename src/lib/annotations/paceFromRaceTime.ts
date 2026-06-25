/**
 * Render-time pace-target annotation. Pure function.
 *
 * Converts the athlete's 5K time (their most recent 5km_run PR) into
 * Hyrox-specific pace zones, picks the zone for a given run, and renders a
 * formatted range like "5:46–6:06 /km" plus, for interval/repeat sessions,
 * a per-rep target split like "400m → 2:10–2:16".
 *
 * This is the "Hyrox running" engine. It is deliberately NOT Runna: no
 * adaptive load, no VO2 modelling, no auto-progression. It gives an honest
 * effort window for the founder-authored session the plan prescribes, with
 * a Hyrox bias — including a `racepace` zone for the compromised 1km you run
 * between stations (your road 1km + ~30s/km of station fatigue).
 *
 * INVARIANT: display-only. Nothing is mutated, nothing is persisted. The
 * founder-authored plan content is the source of truth; this layer decorates
 * run exercises with a target so the athlete sees the effort they're aiming
 * for.
 *
 * Returns null when:
 *   - there's no 5K benchmark (most_recent_5km_pr_seconds)
 *   - the exercise isn't a run (has a station, or has no distance_meters)
 *   - the workout intensity is 'recovery' AND the run isn't an explicit
 *     shakeout (we still show a recovery pace for named shakeouts)
 *
 * Units: all math is seconds-per-km internally; the formatted pace string
 * switches metric/imperial via formatPaceRange. Per-rep split times are
 * unit-agnostic (a 400m rep target is the same clock time either way).
 */

import { formatPaceRange, type UnitsPreference } from '../units';

export type PaceZone =
  | 'recovery'
  | 'easy'
  | 'steady'
  | 'tempo'
  | 'threshold'
  | 'interval'
  | 'racepace';

export interface PaceAnnotation {
  zone: PaceZone;
  zoneLabel: string; // "Race pace", "Threshold", "Easy · Z2" …
  rangeText: string; // e.g., "5:46–6:06 /km"
  perKmSeconds: number; // canonical center; range is ±window
  /** per-rep target split for interval/repeat sessions, e.g. "400m → 2:10–2:16" */
  repText?: string;
  /** one-line coaching cue for the zone */
  cue: string;
}

const ZONE_LABELS: Record<PaceZone, string> = {
  recovery: 'Recovery',
  easy: 'Easy · Z2',
  steady: 'Steady',
  tempo: 'Tempo',
  threshold: 'Threshold',
  interval: 'Intervals',
  racepace: 'Race pace',
};

const ZONE_CUES: Record<PaceZone, string> = {
  recovery: 'Easy shakeout — finish fresher than you started.',
  easy: 'Conversational. Build the aerobic engine.',
  steady: 'Controlled and continuous, still under control.',
  tempo: 'Comfortably hard — holdable for 20–40 min.',
  threshold: 'Hard but repeatable. The engine behind your Hyrox runs.',
  interval: 'At or just under 5K pace. Same split every rep.',
  racepace: 'Your Hyrox 1km — run it like you just left a station.',
};

// Offsets are seconds/km relative to 5K pace. Positive = slower than 5K
// pace, negative = faster. Coach-typical for a single-benchmark
// prescription, with the Hyrox correction that threshold sits *slower*
// than 5K pace and race pace carries ~+30s/km of station fatigue.
const ZONE_OFFSET: Record<PaceZone, number> = {
  recovery: 95,
  easy: 70,
  steady: 45,
  tempo: 22,
  threshold: 10,
  interval: -3,
  racepace: 30,
};

interface ResolvedZones {
  perKm: (z: PaceZone) => number;
}

function zonesFromFiveK(fiveKSeconds: number): ResolvedZones {
  const pace5 = fiveKSeconds / 5; // sec per km at 5K pace
  return {
    perKm: (z) => Math.max(120, Math.round(pace5 + ZONE_OFFSET[z])),
  };
}

/**
 * Classify a run into a zone from its exercise name (most specific) with
 * the workout's intensity_zone as fallback. The plan names runs explicitly
 * ("Tempo Run", "1km Repeat", "400m Repeat", "Race-pace primer", "Long Run"),
 * so the name carries most of the signal.
 */
export function classifyZone(
  name: string | null | undefined,
  intensity: 'recovery' | 'easy' | 'moderate' | 'hard' | 'max'
): PaceZone {
  const n = (name ?? '').toLowerCase();

  if (/race[\s-]?pace/.test(n)) return 'racepace';
  if (/shakeout/.test(n)) return 'recovery';
  if (/warm[\s-]?up|cool[\s-]?down/.test(n)) return 'easy';
  if (/threshold/.test(n)) return 'threshold';
  if (/tempo/.test(n)) return 'tempo';
  if (/repeat|interval/.test(n)) {
    // 1km repeats sit at threshold/CV; shorter repeats are 5K-pace intervals.
    if (/1\s?km|1000\s?m|\b1k\b/.test(n)) return 'threshold';
    return 'interval';
  }
  if (/long run|easy/.test(n)) return 'easy';

  switch (intensity) {
    case 'recovery': return 'recovery';
    case 'easy': return 'easy';
    case 'moderate': return 'steady';
    case 'hard': return 'threshold';
    case 'max': return 'interval';
    default: return 'easy';
  }
}

export interface PaceExerciseInput {
  name: string;
  station: string | null | undefined;
  distance_meters?: number | null;
  sets?: number | null;
}

function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, '0')}`;
}

function distanceLabel(meters: number): string {
  return meters >= 1000 && meters % 1000 === 0 ? `${meters / 1000}km` : `${meters}m`;
}

export function paceTargetFor(
  exercise: PaceExerciseInput,
  workoutZone: 'recovery' | 'easy' | 'moderate' | 'hard' | 'max',
  fiveKSeconds: number | null | undefined,
  units: UnitsPreference = 'metric'
): PaceAnnotation | null {
  if (!fiveKSeconds || fiveKSeconds <= 0) return null;
  // Only run-y exercises: no station + has distance_meters.
  if (exercise.station) return null;
  if (!exercise.distance_meters || exercise.distance_meters <= 0) return null;

  const zone = classifyZone(exercise.name, workoutZone);

  // Active-recovery days carry no pace target unless the run is an explicit
  // shakeout (named), which classifyZone maps to 'recovery'.
  if (workoutZone === 'recovery' && zone !== 'recovery') return null;

  const zones = zonesFromFiveK(fiveKSeconds);
  const perKmSeconds = zones.perKm(zone);

  // Per-rep split for interval / threshold / race-pace repeats of a short,
  // known distance (≤ 2km). Long continuous runs just show pace.
  let repText: string | undefined;
  const n = (exercise.name ?? '').toLowerCase();
  const repeatish = /repeat|interval/.test(n) || (exercise.sets ?? 0) > 1;
  const dist = exercise.distance_meters;
  if (
    repeatish &&
    dist <= 2000 &&
    (zone === 'interval' || zone === 'threshold' || zone === 'racepace')
  ) {
    const km = dist / 1000;
    const win = 8 * km; // proportional ± window, in seconds
    const fast = perKmSeconds * km - win;
    const slow = perKmSeconds * km + win;
    repText = `${distanceLabel(dist)} → ${fmtClock(fast)}–${fmtClock(slow)}`;
  }

  return {
    zone,
    zoneLabel: ZONE_LABELS[zone],
    rangeText: formatPaceRange(perKmSeconds, units),
    perKmSeconds,
    repText,
    cue: ZONE_CUES[zone],
  };
}
