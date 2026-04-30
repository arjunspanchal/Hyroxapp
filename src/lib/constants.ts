export const Colors = {
  // Core — dark theme
  background: '#0E0F11',
  surface: '#1A1B1F',
  surfaceLight: '#22242A',
  surfaceTint: 'rgba(199, 247, 62, 0.08)',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',

  // Accent — lime
  primary: '#C7F73E',
  primaryDark: '#9DCB1F',
  primaryLight: '#DDFF7B',
  primaryMuted: 'rgba(199, 247, 62, 0.12)',

  // Text (on dark)
  text: 'rgba(255, 255, 255, 0.95)',
  textSecondary: 'rgba(255, 255, 255, 0.6)',
  textMuted: 'rgba(255, 255, 255, 0.4)',

  // CTA
  ctaBackground: '#C7F73E',
  ctaText: '#0E0F11',

  // Status
  success: '#4ADE80',
  warning: '#FBBF24',
  error: '#EF4444',

  // Recovery zones (WHOOP semantics)
  recoveryGreen: '#4ADE80',
  recoveryYellow: '#FBBF24',
  recoveryRed: '#EF4444',

  // Misc
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const FontSize = {
  caption: 12,
  body: 14,
  bodyLarge: 16,
  heading: 20,
  title: 28,
  hero: 42,
  stat: 48,
};

export const FontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  extrabold: '800' as const,
  black: '900' as const,
};

export const BorderRadius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  full: 9999,
};

// Shared text styles. Use these instead of re-deriving uppercase/letterSpacing per component.
// "eyebrow" is the only place we keep ALL CAPS — small, tracked, used as section labels.
export const Typography = {
  hero: {
    fontSize: FontSize.title,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.3,
  },
  h1: {
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
  },
  h2: {
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.semibold,
    letterSpacing: -0.1,
  },
  body: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
  },
  bodyStrong: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },
  caption: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.regular,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: FontWeight.semibold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
  },
} as const;

export const HyroxStations = [
  'Ski Erg',
  'Sled Push',
  'Sled Pull',
  'Burpee Broad Jumps',
  'Rowing',
  'Farmers Carry',
  'Sandbag Lunges',
  'Wall Balls',
] as const;

export type HyroxStation = (typeof HyroxStations)[number];

export const ExperienceLevels = ['beginner', 'intermediate', 'competitive'] as const;
export type ExperienceLevel = (typeof ExperienceLevels)[number];

export const PlanPhases = ['foundation', 'build', 'peak', 'taper'] as const;
export type PlanPhase = (typeof PlanPhases)[number];

export const IntensityZones = ['recovery', 'easy', 'moderate', 'hard', 'max'] as const;
export type IntensityZone = (typeof IntensityZones)[number];

export const WorkoutTypes = ['run', 'station', 'hybrid', 'recovery'] as const;
export type WorkoutType = (typeof WorkoutTypes)[number];

// HYROX age division brackets (years)
export const HyroxAgeCategories: ReadonlyArray<{ label: string; min: number; max: number }> = [
  { label: '16-24', min: 16, max: 24 },
  { label: '25-29', min: 25, max: 29 },
  { label: '30-34', min: 30, max: 34 },
  { label: '35-39', min: 35, max: 39 },
  { label: '40-44', min: 40, max: 44 },
  { label: '45-49', min: 45, max: 49 },
  { label: '50-54', min: 50, max: 54 },
  { label: '55-59', min: 55, max: 59 },
  { label: '60-64', min: 60, max: 64 },
  { label: '65-69', min: 65, max: 69 },
  { label: '70+',   min: 70, max: 200 },
];

export function hyroxCategoryForAge(age: number): string | null {
  if (!Number.isFinite(age) || age < 16) return null;
  const match = HyroxAgeCategories.find((c) => age >= c.min && age <= c.max);
  return match ? match.label : null;
}

export const Divisions = ['Open', 'Pro', 'Doubles', 'Relay'] as const;
export type Division = (typeof Divisions)[number];

export const Genders = ['Male', 'Female', 'Other / Prefer not to say'] as const;
export type Gender = (typeof Genders)[number];

export const SessionDurations: ReadonlyArray<{ value: number; label: string }> = [
  { value: 40,  label: '30-45 min' },
  { value: 55,  label: '45-60 min' },
  { value: 70,  label: '60-75 min' },
  { value: 85,  label: '75-90 min' },
  { value: 100, label: '90+ min' },
];

export const Motivations = [
  'Bucket list',
  'Transform my body',
  'Beat my last time',
  'Chase podium',
  'Charity / fund-raise',
  'Other',
] as const;

// Full HYROX-relevant equipment list
export const EquipmentList = [
  'Dumbbells',
  'Kettlebells',
  'Barbell & weights',
  'Pull-up bar',
  'Rowing machine',
  'Ski Erg',
  'Bike / Assault bike',
  'Sled',
  'Wall ball',
  'Box for jumps',
  'Sandbag',
  'Farmers carry handles',
] as const;
