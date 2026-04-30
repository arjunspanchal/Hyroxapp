import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from './Card';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

interface WeekProgressProps {
  weekNumber: number;
  workoutsCompleted: number;
  workoutsTotal: number;
  minutesCompleted: number;
  minutesTotal: number;
  phase?: string;
  onPress?: () => void;
}

export function WeekProgress({
  weekNumber,
  workoutsCompleted,
  workoutsTotal,
  minutesCompleted,
  minutesTotal,
  phase,
  onPress,
}: WeekProgressProps) {
  const workoutsPct = workoutsTotal > 0 ? (workoutsCompleted / workoutsTotal) * 100 : 0;
  const minutesPct = minutesTotal > 0 ? (minutesCompleted / minutesTotal) * 100 : 0;

  const Wrapper: any = onPress ? TouchableOpacity : View;
  const wrapperProps = onPress ? { onPress, activeOpacity: 0.85 } : {};

  return (
    <Wrapper {...wrapperProps}>
    <Card style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Week {weekNumber} overview</Text>
          {phase && <Text style={styles.subtitle}>{capitalize(phase)} phase</Text>}
        </View>
        <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <View style={styles.metricHeader}>
            <Text style={styles.metricLabel}>Workouts</Text>
            <Text style={styles.metricValue}>
              <Text style={styles.metricValueAccent}>{workoutsCompleted}</Text>
              <Text style={styles.metricValueSlash}>/{workoutsTotal}</Text>
            </Text>
          </View>
          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${workoutsPct}%` }]} />
          </View>
        </View>

        <View style={styles.metric}>
          <View style={styles.metricHeader}>
            <Text style={styles.metricLabel}>Minutes</Text>
            <Text style={styles.metricValue}>
              <Text style={styles.metricValueAccent}>{minutesCompleted}</Text>
              <Text style={styles.metricValueSlash}>/{minutesTotal}</Text>
            </Text>
          </View>
          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${minutesPct}%` }]} />
          </View>
        </View>
      </View>
    </Card>
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.semibold,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  metric: {
    flex: 1,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: Spacing.xs + 2,
  },
  metricLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.medium,
  },
  metricValue: {
    fontSize: FontSize.body,
  },
  metricValueAccent: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },
  metricValueSlash: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.regular,
  },
  progressBarTrack: {
    height: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surfaceLight,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
  },
});
