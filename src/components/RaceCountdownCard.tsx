import React, { useMemo } from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';

interface Props {
  /** ISO date string (YYYY-MM-DD), or null when no race scheduled. */
  raceDate: string | null | undefined;
  /** Optional race name to surface above the countdown. */
  raceName?: string | null;
  /** Current phase from the active training plan (foundation|build|peak|taper). */
  phase?: 'foundation' | 'build' | 'peak' | 'taper' | string | null;
  /** Tap target — opens race-input to edit / set the race date. */
  onPress: () => void;
}

/**
 * Whoop-style "today's signal" surface — tells the user where they are
 * in the lead-up to race day. Phase-aware copy, simple visual hierarchy,
 * collapses gracefully when no race is scheduled.
 *
 * INVARIANTS:
 *   - When raceDate is null, renders a CTA to set one.
 *   - When race is today, switches to "TODAY IS RACE DAY" treatment.
 *   - When race has passed, prompts to set the next race.
 */
export function RaceCountdownCard({ raceDate, raceName, phase, onPress }: Props) {
  const { state, weeks, days, label, sublabel, accent } = useMemo(() => {
    if (!raceDate) {
      return {
        state: 'unset' as const,
        weeks: 0,
        days: 0,
        label: 'Set your race date',
        sublabel: 'Anchor your plan to race day.',
        accent: Colors.primary,
      };
    }
    const race = new Date(raceDate + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const msDiff = race.getTime() - today.getTime();
    const totalDays = Math.round(msDiff / (24 * 60 * 60 * 1000));

    if (totalDays < 0) {
      return {
        state: 'past' as const,
        weeks: 0,
        days: Math.abs(totalDays),
        label: 'Race day has passed',
        sublabel: 'Tap to set your next race.',
        accent: Colors.textSecondary,
      };
    }
    if (totalDays === 0) {
      return {
        state: 'today' as const,
        weeks: 0,
        days: 0,
        label: 'Race day',
        sublabel: 'Trust the work. Stay loose. Bring it.',
        accent: Colors.primary,
      };
    }

    const w = Math.floor(totalDays / 7);
    const d = totalDays % 7;
    const phaseCopy =
      totalDays <= 7
        ? 'Race week. Keep moving, stay loose.'
        : phase === 'taper'
          ? 'Taper. Trust the fitness — don\'t chase it.'
          : phase === 'peak'
            ? 'Peak phase. You\'re sharper than you think.'
            : phase === 'build'
              ? 'Build phase. Push the volume.'
              : phase === 'foundation'
                ? 'Foundation. Show up consistently.'
                : 'Show up consistently. The plan does the rest.';

    return {
      state: 'counting' as const,
      weeks: w,
      days: d,
      label:
        w === 0
          ? `${d} ${d === 1 ? 'day' : 'days'} to race`
          : d === 0
            ? `${w} ${w === 1 ? 'week' : 'weeks'} to race`
            : `${w}w ${d}d to race`,
      sublabel: phaseCopy,
      accent: Colors.primary,
    };
  }, [raceDate, phase]);

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={styles.card}>
      <View style={styles.leftAccent} />
      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={styles.eyebrow}>
            {state === 'unset' ? 'NO RACE SET' : state === 'past' ? 'PAST RACE' : 'RACE DAY'}
          </Text>
          {raceName && state !== 'unset' && (
            <Text style={styles.raceName} numberOfLines={1}>
              · {raceName}
            </Text>
          )}
        </View>
        <Text style={[styles.label, state === 'today' && styles.labelToday]}>{label}</Text>
        <Text style={styles.sublabel} numberOfLines={2}>
          {sublabel}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingRight: Spacing.sm + 2,
    overflow: 'hidden',
    marginTop: Spacing.md,
  },
  leftAccent: {
    width: 4,
    backgroundColor: Colors.primary,
  },
  body: {
    flex: 1,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  eyebrow: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
  },
  raceName: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginLeft: 4,
    fontWeight: FontWeight.semibold,
    flex: 1,
  },
  label: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    letterSpacing: -0.5,
    marginTop: 2,
  },
  labelToday: {
    color: Colors.primary,
  },
  sublabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
    lineHeight: 16,
  },
});
