// Aeros design system tokens, ported for React Native — dark variant.
// Source: https://aeros-design-system.vercel.app
//
// Aeros's typography, spacing, radius, and color ramps are preserved verbatim.
// Only the *semantic* color tokens (bg/fg/border/accent) are re-skinned for a
// dark canvas. If the app ever needs a light mode, swap Color, not Ink/Royal.
//
// Use these tokens directly in StyleSheet — do not redefine colors, type, or
// spacing inline. If a value is missing here, add it here first.

import { TextStyle } from 'react-native';

// ---------- Color ramps (Aeros, unchanged) ----------

export const Ink = {
  50:  '#F5F5F5',
  100: '#E5E5E5',
  200: '#C2C2C2',
  400: '#737373',
  600: '#404040',
  800: '#1A1A1A',
  900: '#0A0A0A',
} as const;

export const Royal = {
  50:  '#EEF1FD',
  100: '#C5CEFA',
  200: '#9DAAED',
  400: '#5B78E8',
  600: '#2347D9',
  800: '#1A2F8A',
  900: '#0B1B6B',
} as const;

// ---------- Semantic tokens (dark) ----------

export const Color = {
  // Surfaces — three depth steps so screens, sections, and cards can layer.
  bgCanvas:        Ink[900],          // app/page background
  bgSubtle:        '#141414',         // soft section dividers / striping
  surface:         Ink[800],          // cards, list rows
  surfaceElevated: '#262626',         // floating cards, modals
  bgInverse:       '#FFFFFF',

  // Foreground — keep contrast tied to the Ink ramp.
  fgPrimary:    '#FFFFFF',
  fgSecondary:  Ink[200],
  fgMuted:      Ink[400],
  fgOnInverse:  Ink[900],
  fgOnAccent:   '#FFFFFF',

  // Borders — translucent so they layer cleanly on every surface.
  borderDefault: 'rgba(255, 255, 255, 0.08)',
  borderStrong:  'rgba(255, 255, 255, 0.16)',

  // Accent — Royal 400 reads brighter than Royal 600 on a dark canvas.
  accent:       Royal[400],
  accentMuted:  'rgba(91, 120, 232, 0.14)',
  accentHover:  Royal[200],

  // Status — same fg hex as light Aeros; bg becomes a translucent tint.
  success:    '#16A34A',
  successBg:  'rgba(22, 163, 74, 0.16)',
  warning:    '#F59E0B',
  warningBg:  'rgba(245, 158, 11, 0.16)',
  danger:     '#EF4444',
  dangerBg:   'rgba(239, 68, 68, 0.16)',
  info:       Royal[400],
  infoBg:     'rgba(91, 120, 232, 0.14)',

  transparent: 'transparent',
} as const;

// ---------- Typography ----------

export const FontFamily = {
  // Loaded via @expo-google-fonts; keys must match the loaded font names.
  ui:       'PlusJakartaSans_500Medium',
  uiBold:   'PlusJakartaSans_700Bold',
  uiHeavy:  'PlusJakartaSans_800ExtraBold',
  data:     'IBMPlexMono_400Regular',
  dataMed:  'IBMPlexMono_500Medium',
} as const;

// Aeros type scale. lineHeight chosen at ~1.2 for display/headings, ~1.45 for body.
export const Type = {
  displayXl: { fontSize: 56, fontWeight: '800', lineHeight: 64, fontFamily: FontFamily.uiHeavy },
  displayLg: { fontSize: 42, fontWeight: '800', lineHeight: 50, fontFamily: FontFamily.uiHeavy },
  displayMd: { fontSize: 32, fontWeight: '800', lineHeight: 40, fontFamily: FontFamily.uiHeavy },

  h1: { fontSize: 28, fontWeight: '800', lineHeight: 34, fontFamily: FontFamily.uiHeavy },
  h2: { fontSize: 22, fontWeight: '800', lineHeight: 28, fontFamily: FontFamily.uiHeavy },
  h3: { fontSize: 20, fontWeight: '700', lineHeight: 26, fontFamily: FontFamily.uiBold },
  h4: { fontSize: 16, fontWeight: '700', lineHeight: 22, fontFamily: FontFamily.uiBold },

  bodyLg: { fontSize: 16, fontWeight: '500', lineHeight: 24, fontFamily: FontFamily.ui },
  bodyMd: { fontSize: 14, fontWeight: '500', lineHeight: 20, fontFamily: FontFamily.ui },
  bodySm: { fontSize: 13, fontWeight: '500', lineHeight: 18, fontFamily: FontFamily.ui },
  caption: { fontSize: 12, fontWeight: '500', lineHeight: 16, fontFamily: FontFamily.ui },
  overline: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    fontFamily: FontFamily.uiBold,
  },

  monoMd: { fontSize: 14, fontWeight: '500', lineHeight: 20, fontFamily: FontFamily.dataMed },
  monoSm: { fontSize: 12, fontWeight: '400', lineHeight: 16, fontFamily: FontFamily.data },
} as const satisfies Record<string, TextStyle>;

// ---------- Spacing (4px base) ----------

export const Space = {
  '0':   0,
  '0.5': 2,
  '1':   4,
  '1.5': 6,
  '2':   8,
  '3':   12,
  '4':   16,
  '5':   20,
  '6':   24,
  '8':   32,
  '10':  40,
  '12':  48,
  '16':  64,
  '20':  80,
} as const;

// ---------- Radius ----------

export const Radius = {
  none: 0,
  sm:   4,
  md:   8,
  lg:   12,
  xl:   16,
  '2xl': 20,
  pill: 9999,
} as const;

// ---------- Elevation (RN-flavored shadows; tuned for dark UI) ----------

export const Elevation = {
  none: {
    shadowColor: 'transparent',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  sm: {
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOpacity: 0.30,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOpacity: 0.40,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
} as const;

// ---------- Theme bag (convenience) ----------

export const theme = {
  color: Color,
  ink: Ink,
  royal: Royal,
  font: FontFamily,
  type: Type,
  space: Space,
  radius: Radius,
  elevation: Elevation,
} as const;

export type Theme = typeof theme;
