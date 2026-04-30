// Race-analysis bucket scoring. Used only by /api/races/latest's response
// to drive the critical / needs_work / strong UI buckets on the
// race-analysis screen.
//
// Previously imported synthesis-stack types and WEAKNESS_SWAPS data from
// templates.ts to support a swap-application function which weighted plan
// generation toward weak stations. Plan generation is gone (PR 4) and
// the swap-application function had zero callers — both deleted in PR 8.
// templates.ts dies with that deletion.

interface StationTime {
  station: string;
  time_seconds: number;
}

interface StationAnalysis {
  station: string;
  time_seconds: number;
  benchmark_seconds: number;
  severity: number; // 0-1, higher = worse relative to benchmark
}

// Beginner benchmark times (seconds) — upper range of "acceptable"
const BEGINNER_BENCHMARKS: Record<string, number> = {
  'Ski Erg': 420,           // 7:00
  'Sled Push': 720,         // 12:00
  'Sled Pull': 720,         // 12:00
  'Burpee Broad Jumps': 600, // 10:00
  'Rowing': 390,            // 6:30
  'Farmers Carry': 240,     // 4:00
  'Sandbag Lunges': 720,    // 12:00
  'Wall Balls': 840,        // 14:00
};

export function analyzeWeaknesses(stationTimes: StationTime[]): StationAnalysis[] {
  const analyses: StationAnalysis[] = stationTimes.map((st) => {
    const benchmark = BEGINNER_BENCHMARKS[st.station] || 600;
    const ratio = st.time_seconds / benchmark;
    // Severity: 0 = at or under benchmark, 1+ = significantly over
    const severity = Math.max(0, ratio - 1);
    return {
      station: st.station,
      time_seconds: st.time_seconds,
      benchmark_seconds: benchmark,
      severity,
    };
  });

  // Sort worst first
  return analyses.sort((a, b) => b.severity - a.severity);
}

