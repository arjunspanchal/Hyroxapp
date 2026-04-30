import React from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';
import type { PlanWeek, PlanWorkoutSummary } from '../types';

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface Props {
  visible: boolean;
  /** The week the source workout belongs to. Used to derive same-week swap targets. */
  week: (PlanWeek & { workouts?: PlanWorkoutSummary[] }) | null;
  /** The workout being moved. */
  source: PlanWorkoutSummary | null;
  onClose: () => void;
  onConfirm: (sourceId: string, targetId: string) => Promise<void>;
}

/**
 * Same-week swap UI. Shows the 6 other days of the week with their current
 * contents as swap targets. Cross-week swap is intentionally not exposed —
 * server-side swap_workouts() rejects it anyway, but the UI prevents the
 * user from even attempting.
 */
export function SwapWorkoutModal({ visible, week, source, onClose, onConfirm }: Props) {
  if (!week || !source) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <SafeAreaView />
        </View>
      </Modal>
    );
  }

  const otherDays = [1, 2, 3, 4, 5, 6, 7].filter((d) => d !== source.day_number);
  const workoutsByDay = new Map<number, PlanWorkoutSummary>();
  for (const w of week.workouts || []) workoutsByDay.set(w.day_number, w);

  const handlePick = (targetDay: number) => {
    const target = workoutsByDay.get(targetDay);
    if (!target) {
      // Target is a rest day; same-week swap requires another workout to swap WITH.
      // PR 8 contract is two-workout swap, not "move to empty day."
      Alert.alert(
        'No workout there',
        `Day ${DAY_NAMES[targetDay]} is a rest day — there's no workout to swap with. Pick another day.`
      );
      return;
    }
    Alert.alert(
      'Swap workouts?',
      `${source.title} (${DAY_NAMES[source.day_number]}) ↔ ${target.title} (${DAY_NAMES[targetDay]})`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Swap',
          onPress: async () => {
            await onConfirm(source.id, target.id);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Move to another day</Text>
          <TouchableOpacity onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={24} color={Colors.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.sourceCard}>
          <Text style={styles.sourceLabel}>FROM {DAY_NAMES[source.day_number].toUpperCase()}</Text>
          <Text style={styles.sourceTitle}>{source.title}</Text>
        </View>
        <Text style={styles.hint}>Pick a day to swap with — both workouts move.</Text>
        {otherDays.map((day) => {
          const w = workoutsByDay.get(day);
          return (
            <TouchableOpacity
              key={day}
              style={[styles.dayRow, !w && styles.dayRowEmpty]}
              onPress={() => handlePick(day)}
              activeOpacity={0.85}
            >
              <Text style={styles.dayName}>{DAY_NAMES[day]}</Text>
              {w ? (
                <Text style={styles.dayWorkout} numberOfLines={1}>{w.title}</Text>
              ) : (
                <Text style={styles.dayRest}>Rest day</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  title: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold },
  sourceCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  sourceLabel: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: FontWeight.extrabold, letterSpacing: 1.5, marginBottom: 4 },
  sourceTitle: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  hint: { color: Colors.textMuted, fontSize: FontSize.caption, marginBottom: Spacing.md },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
  },
  dayRowEmpty: { opacity: 0.55 },
  dayName: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold, width: 100 },
  dayWorkout: { color: Colors.textSecondary, fontSize: FontSize.body, flex: 1 },
  dayRest: { color: Colors.textMuted, fontSize: FontSize.caption, fontWeight: FontWeight.extrabold, letterSpacing: 1.5 },
});
