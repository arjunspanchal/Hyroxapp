import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';
import type { Workout, Exercise } from '../types';
import { useUnits } from '../hooks/useUnits';
import { formatDistance } from '../lib/units';

type WorkoutWithExercises = Workout & { exercises: Exercise[] };

// Splits "10 km" / "850m" / "6.21 mi" into numeric value + uppercase unit so
// the stats card can render the unit at a smaller size next to the number.
// Defined at module top-level so it's available wherever the component renders.
function splitFormattedDistance(s: string): { value: string; unit: string } {
  const m = s.match(/^([\d.,]+)\s?(\D+)$/);
  if (m) return { value: m[1], unit: m[2].trim().toUpperCase() };
  return { value: s, unit: '' };
}

interface WeekOverviewModalProps {
  visible: boolean;
  onClose: () => void;
  weekNumber: number;
  totalWeeks: number;
  phase: string;
  startDate: string;
  workouts: WorkoutWithExercises[];
  onSelectDay: (dayNumber: number) => void;
  onViewFullWeek?: () => void;
}

// Color for each workout type (matches WeekStrip)
const typeColors: Record<string, string> = {
  hybrid: Colors.primary,
  run: Colors.success,
  station: Colors.error,
  recovery: Colors.textSecondary,
};

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function WeekOverviewModal({
  visible,
  onClose,
  weekNumber,
  totalWeeks,
  phase,
  startDate,
  workouts,
  onSelectDay,
  onViewFullWeek,
}: WeekOverviewModalProps) {
  const { units } = useUnits();

  // Compute week stats
  const totalMinutes = workouts.reduce((sum, w) => sum + (w.estimated_duration || 0), 0);
  const totalMeters = workouts.reduce((sum, w) => {
    const exerciseDistance = w.exercises.reduce(
      (s, ex) => s + (ex.distance_meters || 0),
      0
    );
    return sum + exerciseDistance;
  }, 0);
  const totalDistance = splitFormattedDistance(formatDistance(totalMeters, units));

  // Compute the date for each day in this week
  const getDayDate = (dayNumber: number): string => {
    // Find the Monday of this week
    const today = new Date();
    const jsDay = today.getDay();
    const daysFromMonday = jsDay === 0 ? 6 : jsDay - 1;
    const monday = new Date(today);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - daysFromMonday);
    const target = new Date(monday);
    target.setDate(monday.getDate() + (dayNumber - 1));
    return `${DAY_NAMES[dayNumber]}, ${MONTHS[target.getMonth()]} ${target.getDate()}`;
  };

  const handleWorkoutPress = (dayNumber: number) => {
    onSelectDay(dayNumber);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerSide} />
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>WEEK {weekNumber} OVERVIEW</Text>
            <Text style={styles.headerSubtitle}>
              {phase.toUpperCase()}  ·  {weekNumber} / {totalWeeks}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeButton} activeOpacity={0.7}>
            <Ionicons name="close" size={26} color={Colors.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.headerDivider} />

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>TOTAL WORKOUTS</Text>
            <Text style={styles.statValue}>{workouts.length}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>TOTAL MINUTES</Text>
            <Text style={styles.statValue}>{totalMinutes}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>DISTANCE</Text>
            <Text style={styles.statValue}>{totalDistance.value}<Text style={styles.statUnit}>{totalDistance.unit}</Text></Text>
          </View>
        </View>

        {/* Workout list */}
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {workouts.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="bed-outline" size={48} color={Colors.textMuted} />
              <Text style={styles.emptyText}>No workouts this week</Text>
            </View>
          ) : (
            workouts.map((workout) => {
              const typeColor = typeColors[workout.type] || Colors.primary;
              const runDistanceM = workout.exercises.reduce(
                (sum, ex) => sum + (ex.distance_meters || 0),
                0
              );
              const runDistanceLabel =
                runDistanceM > 0 ? formatDistance(runDistanceM, units).toUpperCase() : '';

              return (
                <TouchableOpacity
                  key={workout.id}
                  onPress={() => handleWorkoutPress(workout.day_number)}
                  activeOpacity={0.85}
                  style={styles.workoutCard}
                >
                  <View style={[styles.workoutBorder, { backgroundColor: typeColor }]} />
                  <View style={styles.workoutContent}>
                    <View style={styles.workoutRow}>
                      <View style={styles.workoutInfo}>
                        <Text style={styles.workoutTitle}>{workout.title}</Text>
                        <Text style={styles.workoutMeta}>
                          {getDayDate(workout.day_number)}  ·  {workout.estimated_duration}min
                        </Text>
                        <View style={styles.workoutDetailRow}>
                          <Text style={styles.workoutType}>
                            {workout.type.toUpperCase()}
                          </Text>
                          {runDistanceM > 0 && (
                            <>
                              <Text style={styles.workoutDot}>·</Text>
                              <Text style={styles.workoutType}>{runDistanceLabel}</Text>
                            </>
                          )}
                          <Text style={styles.workoutDot}>·</Text>
                          <Text style={styles.workoutType}>
                            {workout.exercises.length} EXERCISES
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.checkbox, workout.is_completed && styles.checkboxChecked]}>
                        {workout.is_completed && (
                          <Ionicons name="checkmark" size={16} color={Colors.black} />
                        )}
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}

          {onViewFullWeek && (
            <Button
              title="View Full Plan"
              onPress={onViewFullWeek}
              variant="outline"
              size="lg"
              style={{ marginTop: Spacing.lg }}
            />
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  headerSide: { width: 40 },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.black,
    letterSpacing: 2,
  },
  headerSubtitle: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  headerDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statLabel: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    marginBottom: Spacing.xs,
  },
  statValue: {
    color: Colors.primary,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
  },
  statUnit: {
    fontSize: FontSize.body,
    color: Colors.textSecondary,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.border,
  },

  // Workout list
  scroll: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  workoutCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
    overflow: 'hidden',
    minHeight: 88,
  },
  workoutBorder: {
    width: 4,
  },
  workoutContent: {
    flex: 1,
    padding: Spacing.md,
  },
  workoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  workoutInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  workoutTitle: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
    marginBottom: 2,
  },
  workoutMeta: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    marginBottom: Spacing.xs,
  },
  workoutDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  workoutType: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1,
  },
  workoutDot: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
  },

  // Checkbox
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },

  // Empty
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    marginTop: Spacing.md,
  },
});
