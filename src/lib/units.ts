/**
 * Distance + pace formatting that respects the user's units preference.
 *
 * The seed plan stores everything in metric (meters, seconds/km). Conversion
 * happens at render time only — never mutates stored values, never persists
 * imperial shadows of metric data. Same display-only invariant as the
 * annotations layer (PR 5).
 *
 * NOTE: weight is intentionally NOT converted. Plan content stores weight as
 * free text ("65% 1RM", "20 kg / 14 kg DBs") so a numeric conversion can't
 * be done safely without corrupting the founder's prescriptions. Weight
 * stays as authored regardless of units preference.
 */

export type UnitsPreference = 'metric' | 'imperial';

const METERS_PER_MILE = 1609.344;
const METERS_PER_YARD = 0.9144;

/**
 * Format a distance in meters for display.
 * Metric: <1000m → "850m", ≥1000m → "10 km" / "1.5 km" (1 decimal if not whole)
 * Imperial: <1609m → "880 yd", ≥1609m → "6.21 mi" (2 decimals, trims trailing zeros)
 */
export function formatDistance(meters: number, units: UnitsPreference): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';

  if (units === 'imperial') {
    if (meters < METERS_PER_MILE) {
      const yards = Math.round(meters / METERS_PER_YARD);
      return `${yards} yd`;
    }
    const miles = meters / METERS_PER_MILE;
    return `${trim(miles, 2)} mi`;
  }

  // metric
  if (meters < 1000) return `${Math.round(meters)}m`;
  const km = meters / 1000;
  return Number.isInteger(km) ? `${km} km` : `${trim(km, 1)} km`;
}

/**
 * Format a pace in seconds-per-kilometer for display.
 * Metric: "5:18 /km"
 * Imperial: convert to seconds-per-mile, render "8:32 /mi"
 */
export function formatPace(secPerKm: number, units: UnitsPreference): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '—';
  const sec = units === 'imperial' ? secPerKm * (METERS_PER_MILE / 1000) : secPerKm;
  return `${formatMinSec(sec)} ${units === 'imperial' ? '/mi' : '/km'}`;
}

/**
 * Format a pace range as "5:08–5:28 /km" (metric) or "8:16–8:48 /mi" (imperial).
 * Takes seconds-per-km for the center and a window in seconds-per-km.
 */
export function formatPaceRange(
  secPerKm: number,
  units: UnitsPreference,
  windowSec = 10
): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '—';
  const lo = Math.max(1, secPerKm - windowSec);
  const hi = secPerKm + windowSec;
  const factor = units === 'imperial' ? METERS_PER_MILE / 1000 : 1;
  const loFmt = formatMinSec(lo * factor);
  const hiFmt = formatMinSec(hi * factor);
  return `${loFmt}–${hiFmt} ${units === 'imperial' ? '/mi' : '/km'}`;
}

// ─── helpers ────────────────────────────────────────────────────────────

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  // Handle the carry case where round-up pushes seconds to 60
  if (s === 60) return `${m + 1}:00`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function trim(value: number, decimals: number): string {
  const fixed = value.toFixed(decimals);
  // Strip trailing zeros: "6.20" → "6.2", "6.00" → "6"
  return fixed.replace(/\.?0+$/, '');
}
