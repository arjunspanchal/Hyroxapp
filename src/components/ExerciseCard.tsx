import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';
import type { Exercise } from '../types';
import type { ExerciseAnnotation } from '../lib/annotations/annotateWorkout';
import { formatDistance } from '../lib/units';
import { useUnits } from '../hooks/useUnits';

interface ExerciseCardProps {
  exercise: Exercise;
  index: number;
  isActive: boolean;
  /**
   * Render-time annotation from src/lib/annotations/annotateWorkout.
   * Display-only: never replaces exercise.name / exercise.station / exercise.notes.
   * The original founder-authored content stays the headline; annotation
   * is rendered alongside as supplementary guidance.
   */
  annotation?: ExerciseAnnotation;
}

/**
 * Per-exercise preview card on the today screen. v1 contract: today is
 * preview-only. Timers and rest countdowns belong inside workout-session,
 * not on the planning surface — the timer button on this card was removed
 * in PR 8.5 to keep the separation of concerns clean.
 */
export function ExerciseCard({ exercise, index, isActive, annotation }: ExerciseCardProps) {
  const { units } = useUnits();
  const details: string[] = [];
  const sets = exercise.sets ?? 0;
  if (exercise.distance_meters && !exercise.reps) {
    // Distance work (run intervals, carries): "6 × 800m" for repeats,
    // just "100m" for a single effort — never the wrong-sounding "1 sets".
    const dist = formatDistance(exercise.distance_meters, units);
    details.push(sets > 1 ? `${sets} × ${dist}` : dist);
  } else {
    if (sets > 1) details.push(`${sets} sets`);
    if (exercise.reps) details.push(`${exercise.reps} reps`);
    if (exercise.distance_meters) details.push(formatDistance(exercise.distance_meters, units));
  }
  if (exercise.weight) details.push(exercise.weight);
  if (exercise.duration_seconds) details.push(formatDuration(exercise.duration_seconds));
  if (exercise.rest_seconds) details.push(`${exercise.rest_seconds}s rest`);

  return (
    <View style={[styles.container, isActive && styles.active]}>
      <View style={[styles.indexBadge, isActive && styles.indexBadgeActive]}>
        <Text style={[styles.indexText, isActive && styles.indexTextActive]}>{index + 1}</Text>
      </View>
      <View style={styles.content}>
        <Text style={styles.name}>{exercise.name}</Text>
        {exercise.station && (
          <Text style={styles.station}>{exercise.station}</Text>
        )}
        <Text style={styles.details}>
          {details.map((d, i) => (
            <Text key={i}>
              {i > 0 && <Text style={styles.detailDot}>  ·  </Text>}
              <Text style={styles.detailValue}>{d}</Text>
            </Text>
          ))}
        </Text>
        {annotation?.paceTarget && (
          <View style={styles.paceBlock}>
            <Text style={styles.pacePill}>
              {annotation.paceTarget.zoneLabel}
              <Text style={styles.paceRange}>  ·  {annotation.paceTarget.rangeText}</Text>
            </Text>
            {annotation.paceTarget.repText && (
              <Text style={styles.paceRep}>Per rep  {annotation.paceTarget.repText}</Text>
            )}
          </View>
        )}
        {exercise.notes && (
          <Text style={styles.notes}>{exercise.notes}</Text>
        )}
        {annotation?.swap && (
          <>
            <Text style={styles.swapPill}>
              Swap: {exercise.station} → {annotation.swap.altName}
            </Text>
            <Text style={styles.swapNote}>{annotation.swap.note}</Text>
          </>
        )}
      </View>
    </View>
  );
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (secs === 0) return `${mins} min`;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md - 2,
    paddingHorizontal: Spacing.md - 2,
    marginBottom: Spacing.sm,
  },
  active: {
    backgroundColor: Colors.surfaceLight,
  },
  indexBadge: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md - 2,
  },
  indexBadgeActive: {
    backgroundColor: Colors.primary,
  },
  indexText: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
  },
  indexTextActive: {
    color: Colors.black,
  },
  content: {
    flex: 1,
  },
  name: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
    marginBottom: 2,
  },
  station: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.medium,
    marginBottom: 2,
  },
  details: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
  },
  detailDot: {
    color: Colors.textMuted,
  },
  detailValue: {
    color: Colors.textSecondary,
  },
  notes: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: 2,
  },
  paceBlock: {
    marginTop: 5,
  },
  pacePill: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
  },
  paceRange: {
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  paceRep: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: 1,
  },
  swapPill: {
    color: Colors.recoveryYellow,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    marginTop: 4,
  },
  swapNote: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: 1,
  },
});
