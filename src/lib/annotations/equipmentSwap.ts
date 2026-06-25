/**
 * Render-time equipment swap annotation. Pure function.
 *
 * Given a station (one of the 8 Hyrox stations, or null) and the user's
 * available_equipment list, returns a swap suggestion if the station's
 * required equipment is missing — or null if the user has what they need
 * (or the exercise isn't a station exercise at all).
 *
 * INVARIANT: this is display-only. The caller never mutates the underlying
 * exercise; the swap annotation is rendered alongside the original exercise
 * name. The founder-authored plan content is the source of truth and is
 * never overwritten.
 *
 * Equipment item strings match `EquipmentList` in src/lib/constants.ts and
 * are the same vocabulary the server's deleted equipment-swap.ts used.
 */

export interface SwapAnnotation {
  altName: string; // e.g., "Air Bike Sprint"
  note: string; // human-readable explanation, shown below the exercise name
}

interface Substitute {
  altName: string;
  note: string;
}

/** Map: equipment item the user might lack → station(s) it affects → fallback. */
const EQUIPMENT_TO_SWAP: Record<string, Record<string, Substitute>> = {
  'Rowing machine': {
    Rowing: {
      altName: 'Air Bike Sprint',
      note: 'No rower — match prescribed duration/distance on bike at equal effort.',
    },
  },
  'Ski Erg': {
    'Ski Erg': {
      altName: 'Alternating Single-arm DB Press + Row',
      note: 'No Ski Erg — perform a tall-kneeling 1-arm DB push-press + bent-row couplet for the prescribed duration.',
    },
  },
  Sled: {
    'Sled Push': {
      altName: 'Heavy DB Walking Squat',
      note: 'No sled — Zercher-hold two heavy DBs and walk in a deep quarter-squat for the prescribed distance.',
    },
    'Sled Pull': {
      altName: 'Heavy Band Rows',
      note: 'No sled — anchor a heavy band and perform hand-over-hand seated rows for the prescribed duration.',
    },
  },
  'Wall ball': {
    'Wall Balls': {
      altName: 'Goblet Squat Thruster',
      note: 'No wall ball — hold a DB/KB at chest, squat-to-press. Keep the same rep count.',
    },
  },
  'Farmers carry handles': {
    'Farmers Carry': {
      altName: 'DB Farmers Walk',
      note: 'Use the two heaviest dumbbells you have. Same distance.',
    },
  },
  Sandbag: {
    'Sandbag Lunges': {
      altName: 'Goblet Lunges',
      note: 'No sandbag — hold a heavy DB/KB at chest. Same distance, same tempo.',
    },
  },
};

// Flattened station → substitute lookup, derived from EQUIPMENT_TO_SWAP.
// Used by the per-session "I don't have it today" override, which is
// independent of the permanent equipment profile (you might own a ski erg
// at your main gym but not at the one you're in right now).
const STATION_TO_SUB: Record<string, Substitute> = (() => {
  const m: Record<string, Substitute> = {};
  for (const stations of Object.values(EQUIPMENT_TO_SWAP)) {
    for (const [station, sub] of Object.entries(stations)) m[station] = sub;
  }
  return m;
})();

/**
 * The build-equivalent substitute for a station, regardless of what the
 * user's profile says they own. Returns null for runs / unmapped stations.
 */
export function substituteForStation(
  station: string | null | undefined
): SwapAnnotation | null {
  if (!station) return null;
  const sub = STATION_TO_SUB[station];
  return sub ? { altName: sub.altName, note: sub.note } : null;
}

export function swapForExercise(
  station: string | null | undefined,
  availableEquipment: string[] | null | undefined
): SwapAnnotation | null {
  if (!station) return null;
  // Case-insensitive match. The equipment vocabulary has drifted over time
  // (early profiles stored Title Case — "Wall Ball" — while the current
  // EquipmentList is sentence case — "Wall ball"). Exact-match would mark
  // owned gear as missing and surface spurious swaps, so we normalize both
  // sides to lower-case before comparing.
  const have = new Set((availableEquipment ?? []).map((e) => e.trim().toLowerCase()));
  const haveItem = (item: string) => have.has(item.trim().toLowerCase());

  for (const [item, stations] of Object.entries(EQUIPMENT_TO_SWAP)) {
    if (haveItem(item)) continue;
    const sub = stations[station];
    if (!sub) continue;
    return { altName: sub.altName, note: sub.note };
  }
  return null;
}
