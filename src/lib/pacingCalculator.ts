/**
 * Hyrox race-time predictor.
 *
 * Inputs: user's most recent PRs (5km run + 8 station times).
 * Output: predicted total finish time + per-segment breakdown.
 *
 * The maths is rough by design — pure addition with calibrated
 * transition time. We don't try to model fatigue accumulation or
 * pacing decay; the user's station PRs already reflect their fresh
 * capacity. The predictor is most accurate when the user has logged
 * recent station PRs (within last 6-8 weeks).
 *
 * Hyrox Open division — 8 runs of 1km + 8 stations + transitions.
 *
 * Run pace estimation when no 1km PR:
 *   Hyrox run pace ≈ user's 5km pace + 20-40s/km, depending on
 *   conditioning. We use +30s/km as a middle estimate.
 *
 * Transition estimate: each station has ~10-15s of "into roxzone +
 * setup + out of roxzone". 16 transitions total (entering and exiting
 * each station). Use 12s × 16 = 192s baseline.
 *
 * Returns null when there's no 5km PR — we can't even estimate runs.
 */

export interface PRsInput {
  five_km_seconds?: number | null;
  one_km_seconds?: number | null;
  ten_km_seconds?: number | null;
  skierg_1000m?: number | null;
  sled_push_lane?: number | null;
  sled_pull_lane?: number | null;
  burpee_bj_80m?: number | null;
  rowing_1000m?: number | null;
  farmers_lane?: number | null;
  sandbag_lunges_lane?: number | null;
  wall_balls_for_time?: number | null;
}

export interface PaceSegment {
  label: string;
  seconds: number;
  source: 'pr' | 'estimated';
  hint?: string;
}

export interface PacingPrediction {
  totalSeconds: number;
  runPaceSecondsPerKm: number;
  segments: PaceSegment[];
  // % of segments that come from PRs vs estimated defaults.
  confidence: number;
}

const STATION_DEFAULTS_OPEN_M: Record<string, number> = {
  // Rough median Open-male defaults when no PR is available. Used so
  // the predictor still produces something for new users; clearly
  // marked as 'estimated'.
  skierg_1000m: 270,        // 4:30
  sled_push_lane: 90,        // 1:30
  sled_pull_lane: 95,        // 1:35
  burpee_bj_80m: 360,        // 6:00
  rowing_1000m: 240,         // 4:00
  farmers_lane: 80,          // 1:20
  sandbag_lunges_lane: 360,  // 6:00
  wall_balls_for_time: 420,  // 7:00
};

export function predictHyroxFinish(prs: PRsInput): PacingPrediction | null {
  const fiveK = prs.five_km_seconds;
  if (!fiveK || fiveK <= 0) return null;

  // Estimate Hyrox run pace: 5K pace + 30s/km of "race fatigue + station
  // load" overhead. If user has a 1km PR, use that directly.
  const fiveKPace = fiveK / 5; // seconds per km
  let runPaceSecondsPerKm: number;
  if (prs.one_km_seconds && prs.one_km_seconds > 0) {
    runPaceSecondsPerKm = prs.one_km_seconds + 25; // single-1km fresh + Hyrox overhead
  } else {
    runPaceSecondsPerKm = Math.round(fiveKPace + 30);
  }

  let prCount = 0;
  let totalCount = 0;
  const stationSegments: PaceSegment[] = [];
  const stations: Array<{ key: keyof PRsInput; label: string }> = [
    { key: 'skierg_1000m', label: '1. SkiErg 1000m' },
    { key: 'sled_push_lane', label: '2. Sled Push (lane)' },
    { key: 'sled_pull_lane', label: '3. Sled Pull (lane)' },
    { key: 'burpee_bj_80m', label: '4. Burpee Broad Jumps 80m' },
    { key: 'rowing_1000m', label: '5. Rowing 1000m' },
    { key: 'farmers_lane', label: '6. Farmers Carry 200m' },
    { key: 'sandbag_lunges_lane', label: '7. Sandbag Lunges 100m' },
    { key: 'wall_balls_for_time', label: '8. Wall Balls 100' },
  ];
  for (const s of stations) {
    totalCount++;
    const pr = prs[s.key] as number | undefined | null;
    if (pr && pr > 0) {
      prCount++;
      stationSegments.push({ label: s.label, seconds: pr, source: 'pr' });
    } else {
      stationSegments.push({
        label: s.label,
        seconds: STATION_DEFAULTS_OPEN_M[s.key],
        source: 'estimated',
        hint: 'Estimated — log a PR for a sharper prediction.',
      });
    }
  }

  // Interleave runs between stations: 8 runs of 1km.
  const segments: PaceSegment[] = [];
  for (let i = 0; i < 8; i++) {
    segments.push({
      label: `Run ${i + 1} — 1km`,
      seconds: runPaceSecondsPerKm,
      source: prs.one_km_seconds ? 'pr' : 'estimated',
    });
    segments.push(stationSegments[i]);
  }

  // Transitions baseline: ~12s × 16 boundaries.
  const transitionSeconds = 12 * 16;
  segments.push({
    label: 'Transitions',
    seconds: transitionSeconds,
    source: 'estimated',
    hint: '~12s × 16 in-and-out of Roxzone.',
  });

  const totalSeconds = segments.reduce((acc, s) => acc + s.seconds, 0);
  const confidence = totalCount > 0 ? prCount / totalCount : 0;

  return { totalSeconds, runPaceSecondsPerKm, segments, confidence };
}

export function formatSecondsAsClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}
