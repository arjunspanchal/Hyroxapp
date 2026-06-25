/**
 * Per-exercise form guides — accurate, text-based technique cues drawn from
 * the HYROX movement standards and standard strength coaching. These are the
 * reliable "How to" content shown in the workout session's demo slot.
 *
 * Why text (for now): AI-generated *form* video is biomechanically unreliable,
 * and wrong technique demos cause injury / no-reps. These cues are correct and
 * ship over-the-air. When reviewed video demos exist, a `media_url` is added
 * per exercise and plays above these cues — the cues stay as the caption.
 */

export interface ExerciseGuide {
  /** Ordered form cues — keep to 3–5, imperative, scannable mid-workout. */
  steps: string[];
  /** The single most common fault / no-rep to avoid. */
  watch?: string;
  /** Load + kit basics: the weight, what to log, and gym substitutes. */
  equipment?: string;
  /** Optional future video asset (mp4). Empty until reviewed footage exists. */
  mediaUrl?: string;
}

// Keyed by the 8 stations + common strength lifts + a running fallback.
const STATION_GUIDES: Record<string, ExerciseGuide> = {
  'Wall Balls': {
    steps: [
      'Stand an arm’s length from the wall, ball at your chest, feet shoulder-width.',
      'Drop into a full squat — hips below the knee crease.',
      'Drive up explosively and throw to the target (3 m men / 2.7 m women).',
      'Catch on the way down and absorb straight into the next squat.',
    ],
    watch: 'Half-squats and missing the target line both no-rep.',
    equipment: 'Medicine ball: 6 kg (men) / 4 kg (women). No wall-ball? Use a med ball and mark the target height on a wall.',
  },
  'Sled Push': {
    steps: [
      'Low body angle, arms long, grip the high or low posts.',
      'Drive through the balls of your feet with short, powerful steps.',
      'Hips low, back flat — push the floor away, don’t lean on the sled.',
    ],
    watch: 'Standing too upright kills your leg drive.',
    equipment: 'Total sled weight (incl. sled): 152 kg (men) / 102 kg (women). No sled? Heavy prowler, or a loaded Zercher march for the distance.',
  },
  'Sled Pull': {
    steps: [
      'Hand-over-hand on the rope, staying low with a braced core.',
      'Sit your hips back; pull with back and legs, not just arms.',
      'Reset your feet between pulls and keep constant tension.',
    ],
    watch: 'Letting the sled stall makes restarting it far harder.',
    equipment: 'Total sled weight: 103 kg (men) / 78 kg (women). No sled? Anchor a heavy band and pull hand-over-hand.',
  },
  'Ski Erg': {
    steps: [
      'Reach tall, arms overhead, slight hinge at the hips.',
      'Crunch the core and drive the handles down to your hips.',
      'Finish with the hip hinge; let the arms recover up smoothly.',
    ],
    watch: 'Pulling with arms only burns out your grip early.',
    equipment: 'Concept2 SkiErg. No ski? Use the rower or air bike for equal time at equal effort.',
  },
  Rowing: {
    steps: [
      'Drive order: legs → core → arms. Recovery: arms → core → legs.',
      'Push with the legs first, then swing the hips, then pull to the sternum.',
      'Keep the rate controlled (~26–28 spm) — long powerful strokes.',
    ],
    watch: 'Yanking with the arms early shortens every stroke.',
    equipment: 'Concept2 rower, damper 4–6. No rower? Use the ski erg or air bike for equal time.',
  },
  'Burpee Broad Jumps': {
    steps: [
      'Chest to the floor, then stand and jump forward — not up.',
      'Land soft with bent knees; minimise steps between reps.',
      'Pace it deliberately — broad jumps spike your heart rate fast.',
    ],
    watch: 'Going out too hot here wrecks the run that follows.',
    equipment: 'Bodyweight only. Mark each jump line on the floor with tape or chalk.',
  },
  'Farmers Carry': {
    steps: [
      'Stand tall, shoulders back and down, brace the core.',
      'Grip hard and walk with quick, controlled steps.',
      'Only set down if the alternative is dropping them.',
    ],
    watch: 'Don’t let the shoulders round forward under load.',
    equipment: 'Race load: 24 kg (men) / 16 kg (women) per hand — log the TOTAL across both hands (≈48 / 32 kg) and EXCLUDE your bodyweight, it doesn’t count. Dumbbells or kettlebells are fine if you don’t have farmers handles.',
  },
  'Sandbag Lunges': {
    steps: [
      'Bag high on your upper back, both hands holding it in place.',
      'Step into a lunge until the back knee touches the floor.',
      'Drive up tall before the next step; keep the torso upright.',
    ],
    watch: 'The back knee must touch each rep or it no-reps.',
    equipment: 'Sandbag: 20 kg (men) / 10 kg (women), held on your back — exclude bodyweight. No sandbag? A loaded backpack or a single heavy DB held at the chest.',
  },
};

// Matched by keyword in the exercise name (strength lifts + runs).
const NAME_GUIDES: Array<{ test: RegExp; guide: ExerciseGuide }> = [
  { test: /front squat/i, guide: { steps: ['Bar on the front rack, elbows high.', 'Brace, sit hips down to depth, torso tall.', 'Drive through midfoot; knees track toes.'] } },
  { test: /back squat|squat/i, guide: { steps: ['Brace hard before you unrack.', 'Hips back and down to depth.', 'Drive through midfoot; knees track over toes.'], watch: 'Don’t let the chest collapse forward.' } },
  { test: /romanian deadlift|rdl|deadlift/i, guide: { steps: ['Soft knees, hinge at the hips.', 'Keep the bar close, dragging the legs.', 'Feel the hamstrings load; spine stays neutral.'], watch: 'Rounding the lower back — hinge, don’t squat it.' } },
  { test: /overhead press|ohp|press/i, guide: { steps: ['Brace, ribs down, bar at the shoulders.', 'Press over the crown of your head.', 'Lock out tall with the bar over midfoot.'] } },
  { test: /weighted pull-up|pull-up|pullup|pull up/i, guide: { steps: ['Full dead hang to start.', 'Pull chin clearly over the bar.', 'Lower under control — no kipping.'] } },
  { test: /bench/i, guide: { steps: ['Shoulder blades pinched, feet planted.', 'Lower to mid-chest with control.', 'Press up and slightly back to lockout.'] } },
  { test: /barbell row|row/i, guide: { steps: ['Hinge to ~45°, flat back.', 'Pull to the lower ribs, elbows back.', 'Squeeze the shoulder blades, lower slow.'] } },
  { test: /kb swing|kettlebell swing|swing/i, guide: { steps: ['Hinge and hike the bell back.', 'Snap the hips to float it to chest height.', 'It’s a hinge, not a squat or a lift with the arms.'] } },
  { test: /lunge/i, guide: { steps: ['Long step out, torso tall.', 'Back knee to the floor.', 'Drive up through the front heel.'] } },
  { test: /plank/i, guide: { steps: ['Forearms down, elbows under shoulders.', 'Straight line head to heels.', 'Brace the core and glutes — no sagging.'] } },
  { test: /run|jog|tempo|interval|repeat|sprint/i, guide: { steps: ['Settle into the target pace zone.', 'Relaxed shoulders, quick light cadence (~180 spm).', 'On easy efforts you should be able to talk.'], watch: 'Going out faster than the zone costs you later.' } },
];

export function guideForExercise(ex: { name?: string | null; station?: string | null }): ExerciseGuide | null {
  if (ex.station && STATION_GUIDES[ex.station]) return STATION_GUIDES[ex.station];
  const n = ex.name ?? '';
  for (const { test, guide } of NAME_GUIDES) {
    if (test.test(n)) return guide;
  }
  return null;
}
