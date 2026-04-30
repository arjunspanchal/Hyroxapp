import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';
import type { PlanWeek, PlanWorkoutSummary } from '../types';

const DAY_LABELS = ['', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

interface Props {
  week: PlanWeek & { workouts?: PlanWorkoutSummary[] };
  isExpanded: boolean;
  onToggle: () => void;
  isCurrentWeek: boolean;
  isPastWeek: boolean;
  /** Callback fires when the user taps a workout to initiate a same-week swap. */
  onRequestSwap: (workoutId: string) => void;
}

/**
 * Read-only week card for the plan tab. The v1 contract is "plan is the
 * founder's IP" — the only mutation we expose at this level is same-week
 * swap (skip lives on the today/workout-session surfaces, not here).
 *
 * Replaces the previous editable week card from PR 7. The drag/add/delete
 * affordances and their associated state machinery (518 LOC) died in PR 8.
 */
export function WeekCard({ week, isExpanded, onToggle, isCurrentWeek, isPastWeek, onRequestSwap }: Props) {
  const workouts = (week.workouts || []).slice().sort((a, b) => a.day_number - b.day_number);
  const workoutCount = workouts.length;

  return (
    <View style={[styles.card, isCurrentWeek && styles.cardCurrent, isPastWeek && styles.cardPast]}>
      <TouchableOpacity onPress={onToggle} style={styles.header} activeOpacity={0.85}>
        <View style={styles.headerLeft}>
          {isCurrentWeek && <View style={styles.currentDot} />}
          <Text style={[styles.weekNumber, isCurrentWeek && styles.weekNumberCurrent]}>
            WEEK {week.week_number}
          </Text>
          <View style={styles.phaseBadge}>
            <Text style={styles.phaseText}>{week.phase.toUpperCase()}</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.countText}>{workoutCount}</Text>
          <Ionicons
            name={isExpanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={Colors.textMuted}
          />
        </View>
      </TouchableOpacity>

      {isExpanded && (
        <View style={styles.body}>
          {week.description ? <Text style={styles.description}>{week.description}</Text> : null}
          {[1, 2, 3, 4, 5, 6, 7].map((day, idx) => {
            const w = workouts.find((x) => x.day_number === day);
            const isLast = idx === 6;
            return (
              <View key={day} style={[styles.dayRow, isLast && styles.dayRowLast]}>
                <Text style={[styles.dayLabel, !w && styles.dayLabelOff]}>{DAY_LABELS[day]}</Text>
                <View style={styles.dayContent}>
                  {w ? (
                    <TouchableOpacity
                      style={styles.workoutTap}
                      onPress={() => onRequestSwap(w.id)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.workoutTitle,
                          w.status === 'skipped' && styles.workoutTitleSkipped,
                        ]}
                        numberOfLines={1}
                      >
                        {w.title}
                      </Text>
                      {w.estimated_duration ? (
                        <Text style={styles.workoutDuration}>{w.estimated_duration}m</Text>
                      ) : null}
                      <Ionicons name="swap-vertical" size={16} color={Colors.textMuted} />
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.restDay}>REST</Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
    overflow: 'hidden',
    borderLeftWidth: 3,
    borderLeftColor: Colors.transparent,
  },
  cardCurrent: { borderLeftColor: Colors.primary, backgroundColor: Colors.surfaceLight },
  cardPast: { opacity: 0.55 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.md },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flex: 1 },
  weekNumber: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.black, letterSpacing: 1 },
  weekNumberCurrent: { color: Colors.primary },
  phaseBadge: { backgroundColor: Colors.background, paddingHorizontal: Spacing.sm, paddingVertical: 3, borderRadius: BorderRadius.sm },
  phaseText: { color: Colors.textSecondary, fontSize: 10, fontWeight: FontWeight.extrabold, letterSpacing: 1.5 },
  currentDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  countText: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: FontWeight.extrabold, letterSpacing: 1 },
  body: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.sm,
  },
  description: { color: Colors.textMuted, fontSize: FontSize.caption, fontStyle: 'italic', marginBottom: Spacing.sm },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  dayRowLast: { borderBottomWidth: 0 },
  dayLabel: { color: Colors.text, fontSize: FontSize.caption, fontWeight: FontWeight.extrabold, letterSpacing: 1, width: 36 },
  dayLabelOff: { color: Colors.textMuted },
  dayContent: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  workoutTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  workoutTitle: { color: Colors.textSecondary, fontSize: FontSize.body, flex: 1 },
  workoutTitleSkipped: { color: Colors.textMuted, textDecorationLine: 'line-through' },
  workoutDuration: { color: Colors.textMuted, fontSize: FontSize.caption, fontWeight: FontWeight.bold },
  restDay: { color: Colors.textMuted, fontSize: FontSize.caption, fontWeight: FontWeight.extrabold, letterSpacing: 2 },
});
