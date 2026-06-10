import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../src/components/Button';
import { WeekCard } from '../../src/components/WeekCard';
import { SwapWorkoutModal } from '../../src/components/SwapWorkoutModal';
import { AppHeader } from '../../src/components/AppHeader';
import { usePlan } from '../../src/hooks/usePlan';
import { useWorkout } from '../../src/hooks/useWorkout';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';
import type { PlanWeek, PlanWorkoutSummary } from '../../src/types';

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

export default function PlanScreen() {
  const {
    plan,
    currentWeek,
    phases,
    weeksUntilRace,
    loading: planLoading,
    error: planError,
    refresh: refreshPlan,
    swapWorkouts,
  } = usePlan();

  const { assignPlan } = useWorkout();

  // Track which weeks are expanded in the Full Plan section
  const [expandedWeeks, setExpandedWeeks] = useState<Set<number>>(new Set());

  // Same-week swap modal state
  const [swapSource, setSwapSource] = useState<{
    week: PlanWeek & { workouts?: PlanWorkoutSummary[] };
    workout: PlanWorkoutSummary;
  } | null>(null);

  // Pull-to-refresh. MUST live above early-return branches so React
  // sees the same hook order on every render (rules-of-hooks).
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refreshPlan(); } finally { setRefreshing(false); }
  }, [refreshPlan]);

  // Auto-expand the current week once data is loaded
  useEffect(() => {
    if (currentWeek && expandedWeeks.size === 0) {
      setExpandedWeeks(new Set([currentWeek]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWeek]);

  const toggleWeek = (weekNumber: number) => {
    setExpandedWeeks((prev) => {
      const next = new Set(prev);
      if (next.has(weekNumber)) next.delete(weekNumber);
      else next.add(weekNumber);
      return next;
    });
  };

  const handleRequestSwap = (workoutId: string) => {
    if (!plan) return;
    for (const week of plan.weeks) {
      const w = (week.workouts || []).find((x) => x.id === workoutId);
      if (w) {
        setSwapSource({ week, workout: w });
        return;
      }
    }
  };

  // ─── Loading ───
  if (planLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <AppHeader title="Your plan" />
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.stateText}>Loading plan…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (planError) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <AppHeader title="Your plan" />
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={56} color={Colors.error} />
          <Text style={styles.stateTitle}>Something went wrong</Text>
          <Text style={styles.stateText}>{planError}</Text>
          <Button title="Retry" onPress={refreshPlan} size="lg" style={{ marginTop: Spacing.lg }} />
        </View>
      </SafeAreaView>
    );
  }

  if (!plan) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <AppHeader title="Your plan" />
        <View style={styles.centerState}>
          <Ionicons name="calendar-outline" size={56} color={Colors.primary} />
          <Text style={styles.stateTitle}>No plan yet</Text>
          <Text style={styles.stateText}>
            Start your 12-week plan to see your periodized schedule. Founder-authored, intermediate Open.
          </Text>
          <Button
            title="Start my plan"
            onPress={async () => {
              await assignPlan();
              await refreshPlan();
            }}
            size="lg"
            style={{ marginTop: Spacing.lg }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader title="Your plan" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Compact header */}
        <View style={styles.headerRow}>
          <Text style={styles.title}>Plan</Text>
          <Text style={styles.subtitle}>
            {capitalize(plan.tier)} · {plan.total_weeks} weeks
          </Text>
        </View>

        {/* Progress Overview */}
        <View style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>Week {currentWeek} of {plan.total_weeks}</Text>
            {weeksUntilRace !== null && weeksUntilRace > 0 && (
              <Text style={styles.raceCountdown}>
                <Text style={styles.raceNumber}>{weeksUntilRace}</Text>
                <Text style={styles.raceLabel}> wk to race</Text>
              </Text>
            )}
          </View>
          <View style={styles.progressBar}>
            <View
              style={[styles.progressFill, { width: `${(currentWeek / plan.total_weeks) * 100}%` }]}
            />
          </View>
        </View>

        {/* Phases — compact inline row */}
        {phases.length > 0 && (
          <View style={styles.phaseStrip}>
            {phases.map((phase) => (
              <View
                key={phase.phase}
                style={[
                  styles.phasePill,
                  phase.isActive && styles.phasePillActive,
                  phase.isPast && styles.phasePillPast,
                ]}
              >
                <Text
                  style={[styles.phasePillName, phase.isActive && styles.phasePillNameActive]}
                  numberOfLines={1}
                >
                  {phase.name}
                </Text>
                <Text style={styles.phasePillWeeks}>{phase.weekRange}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.sectionTitle}>Schedule</Text>
        {plan.weeks.map((week) => (
          <WeekCard
            key={week.id}
            week={week}
            isExpanded={expandedWeeks.has(week.week_number)}
            onToggle={() => toggleWeek(week.week_number)}
            isCurrentWeek={week.week_number === currentWeek}
            isPastWeek={week.week_number < currentWeek}
            onRequestSwap={handleRequestSwap}
          />
        ))}
      </ScrollView>

      <SwapWorkoutModal
        visible={swapSource !== null}
        week={swapSource?.week ?? null}
        source={swapSource?.workout ?? null}
        onClose={() => setSwapSource(null)}
        onConfirm={async (a, b) => {
          await swapWorkouts(a, b);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },

  centerState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  stateTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.semibold,
    marginTop: Spacing.lg,
  },
  stateText: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: Spacing.sm,
    lineHeight: 22,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
    marginTop: Spacing.xs,
  },
  title: { color: Colors.text, fontSize: FontSize.title, fontWeight: FontWeight.bold, letterSpacing: -0.3 },
  subtitle: { color: Colors.textSecondary, fontSize: FontSize.caption },

  progressCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: Spacing.sm,
  },
  progressLabel: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  raceCountdown: { fontSize: FontSize.caption },
  raceNumber: { color: Colors.primary, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  raceLabel: { color: Colors.textSecondary, fontSize: FontSize.caption },
  progressBar: {
    height: 6,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
  },
  progressFill: { height: 6, backgroundColor: Colors.primary, borderRadius: BorderRadius.full },

  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.medium,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },

  phaseStrip: { flexDirection: 'row', gap: Spacing.xs + 2, marginBottom: Spacing.md },
  phasePill: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs + 2,
    alignItems: 'center',
  },
  phasePillActive: { backgroundColor: Colors.surfaceTint },
  phasePillPast: { opacity: 0.45 },
  phasePillName: { color: Colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.medium },
  phasePillNameActive: { color: Colors.primary, fontWeight: FontWeight.semibold },
  phasePillWeeks: { color: Colors.textMuted, fontSize: FontSize.caption, marginTop: 2 },
});
