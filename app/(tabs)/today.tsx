import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Alert, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ExerciseCard } from '../../src/components/ExerciseCard';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { ExpandableCalendar } from '../../src/components/ExpandableCalendar';
import { AppHeader } from '../../src/components/AppHeader';
import { WeekProgress } from '../../src/components/WeekProgress';
import { WeekOverviewModal } from '../../src/components/WeekOverviewModal';
import { useWorkout } from '../../src/hooks/useWorkout';
import { usePlan } from '../../src/hooks/usePlan';
import { useAuth } from '../../src/context/AuthContext';
import { useProfile } from '../../src/hooks/useProfile';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';
import { annotateWorkout, swapCount } from '../../src/lib/annotations/annotateWorkout';
import { useUnits } from '../../src/hooks/useUnits';
import { useNewPRsThisWeek } from '../../src/hooks/useNewPRsThisWeek';
import { formatPRValue } from '../../src/components/PRRow';
import { RaceCountdownCard } from '../../src/components/RaceCountdownCard';
import { useStrava, useStravaRuns } from '../../src/hooks/useStrava';
import { STRAVA_ENABLED } from '../../src/lib/features';

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

// Local YYYY-MM-DD (no UTC shift — matters in tz ahead of/behind UTC).
function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function formatRunMeta(distanceMeters: number, seconds: number): string {
  const km = distanceMeters / 1000;
  const kmStr = km >= 10 ? km.toFixed(0) : km.toFixed(1);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${kmStr} km · ${m}:${s.toString().padStart(2, '0')}`;
}

export default function TodayScreen() {
  const {
    weekData,
    selectedWorkout,
    selectedDayNumber,
    setSelectedDayNumber,
    isRestDay,
    hasPlan,
    isViewingToday,
    weekStats,
    loading,
    error,
    activeExerciseIndex,
    completeWorkout,
    assignPlan,
    goToDate,
    navigating,
    refreshCurrentView,
  } = useWorkout();
  const { user } = useAuth();
  const { profile } = useProfile();
  const { plan, setWorkoutStatus, refresh: refreshPlan } = usePlan();
  const { units } = useUnits();
  const { newPrs } = useNewPRsThisWeek();
  const [refreshing, setRefreshing] = useState(false);

  // Pull-to-refresh refetches week + plan. (The old version read `.refresh`
  // off the imported hook FUNCTION — a silent no-op, so pull-to-refresh
  // never actually refreshed the week.)
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshPlan?.(), refreshCurrentView()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshPlan, refreshCurrentView]);

  // Refetch the viewed week when the screen regains focus — this is how
  // Today learns that a workout was completed in workout-session/summary.
  // Skip the first focus (the mount effect already fetched).
  const hadFirstFocus = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!hadFirstFocus.current) {
        hadFirstFocus.current = true;
        return;
      }
      refreshCurrentView();
    }, [refreshCurrentView])
  );

  // Render-time annotation: swap suggestions + pace targets. Pure function.
  // Memo invalidates on profile.updated_at so post-onboarding edits or
  // race-result entries re-flow annotations on the next render. Also
  // invalidates on units change so pace ranges re-format.
  const annotatedWorkout = useMemo(
    () => (selectedWorkout ? annotateWorkout(selectedWorkout, profile, units) : null),
    [selectedWorkout?.id, profile?.user_id, profile?.updated_at, units, selectedWorkout]
  );
  const swapsNeeded = annotatedWorkout ? swapCount(annotatedWorkout) : 0;

  // Strava "Covered" — for run days, surface a matching imported run so the
  // athlete doesn't double-log a run they already did in Runna / on their Watch.
  const strava = useStrava(STRAVA_ENABLED);
  const { runForDate } = useStravaRuns(STRAVA_ENABLED && strava.status.connected);
  const selectedDateStr = useMemo(() => {
    const start = weekData?.week?.start_date;
    if (!start || !selectedDayNumber) return null;
    const d = new Date(start + 'T00:00:00');
    d.setDate(d.getDate() + (selectedDayNumber - 1));
    return localDateStr(d);
  }, [weekData?.week?.start_date, selectedDayNumber]);
  const coveredRun =
    STRAVA_ENABLED && selectedWorkout?.type === 'run' ? runForDate(selectedDateStr) : null;

  const [weekOverviewVisible, setWeekOverviewVisible] = useState(false);

  const firstName = getFirstName(profile?.full_name, user?.email);

  // ─── Loading state ───
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.stateText}>Loading this week…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Error state ───
  if (error) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={56} color={Colors.error} />
          <Text style={styles.stateTitle}>Something went wrong</Text>
          <Text style={styles.stateText}>{error}</Text>
          <Button title="Retry" onPress={assignPlan} size="lg" style={{ marginTop: Spacing.lg }} />
        </View>
      </SafeAreaView>
    );
  }

  // ─── No plan state ───
  if (!hasPlan) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.centerState}>
          <Ionicons name="barbell-outline" size={56} color={Colors.primary} />
          <Text style={styles.stateTitle}>Let's start training</Text>
          <Text style={styles.stateText}>
            Get a 12-week Hyrox plan anchored to your race date. Founder-authored, intermediate Open division.
          </Text>
          <Button
            title="Start my plan"
            onPress={assignPlan}
            size="lg"
            style={{ marginTop: Spacing.lg }}
          />
        </View>
      </SafeAreaView>
    );
  }

  // We have a plan — render the full screen
  const week = weekData!.week!;
  const todayDayNumber = weekData!.today_day_number;

  // Greeting logic
  let greetingMain: string;
  let greetingSub: string;
  if (!isViewingToday) {
    // Preview mode — show which day + short date we're looking at
    const viewedDate = (() => {
      const monday = new Date(week.start_date);
      monday.setDate(monday.getDate() + (selectedDayNumber - 1));
      return monday.toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
      });
    })();
    greetingMain = `${DAY_NAMES[selectedDayNumber]} · ${viewedDate}`;
    greetingSub = isRestDay ? 'Rest day — no workout scheduled.' : 'Tap Back to today to log this session.';
  } else if (isRestDay) {
    greetingMain = `Rest up, ${firstName}`;
    greetingSub = 'Recovery fuels progress.';
  } else if (selectedWorkout?.is_completed) {
    greetingMain = `Nice work, ${firstName}`;
    greetingSub = 'Workout logged. Rest up.';
  } else {
    greetingMain = `Hey ${firstName}`;
    greetingSub = "Today's session is ready when you are.";
  }

  // Intensity zone color for the badge on the workout card
  const zoneColors: Record<string, string> = {
    recovery: Colors.recoveryGreen,
    easy: Colors.recoveryGreen,
    moderate: Colors.recoveryYellow,
    hard: Colors.error,
    max: Colors.error,
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader busy={navigating} showBell />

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
        {/* Week Selector Header */}
        <View style={styles.weekHeader}>
          <Text style={styles.weekHeaderLabel}>
            Week <Text style={styles.weekHeaderNumber}>{week.number}</Text>
            <Text style={styles.weekHeaderTotal}> of {week.total}</Text>
            <Text style={styles.weekHeaderTotal}> · {capitalize(week.phase)}</Text>
          </Text>
        </View>

        {/* Week / Month Calendar */}
        <ExpandableCalendar
          planStartDate={plan?.start_date || null}
          planWeeks={plan?.weeks || []}
          currentWeekNumber={week.number}
          currentWeekStartDate={week.start_date}
          currentWeekWorkouts={weekData!.workouts}
          todayDayNumber={todayDayNumber}
          selectedDayNumber={selectedDayNumber}
          raceDate={profile?.race_date || null}
          onDayPress={setSelectedDayNumber}
          onDatePress={(iso) => goToDate(iso, plan ? { plan } : undefined)}
        />

        {/* Greeting */}
        <View style={styles.greeting}>
          <Text style={styles.greetingMain}>{greetingMain}</Text>
          <View style={styles.greetingAccent} />
          <Text style={styles.greetingSub}>{greetingSub}</Text>
        </View>

        {/* Race countdown — phase-aware signal anchoring users to race day.
            Tap routes to /races (multi-race list) rather than /race-input
            so users can manage multiple Hyrox dates per year. */}
        <RaceCountdownCard
          raceDate={profile?.race_date ?? plan?.race_date ?? null}
          raceName={profile?.race_name ?? null}
          phase={week.phase}
          onPress={() => router.push('/races')}
        />

        {/* Week Progress */}
        <WeekProgress
          weekNumber={week.number}
          workoutsCompleted={weekStats.workoutsCompleted}
          workoutsTotal={weekStats.workoutsTotal}
          minutesCompleted={weekStats.minutesCompleted}
          minutesTotal={weekStats.minutesTotal}
          phase={week.phase}
          onPress={() => setWeekOverviewVisible(true)}
        />

        {/* Back-to-today button when previewing */}
        {!isViewingToday && (
          <Button
            title="Back to Today"
            onPress={() => setSelectedDayNumber(todayDayNumber)}
            variant="ghost"
            size="md"
            style={{ marginTop: Spacing.md }}
          />
        )}

        {/* New PRs this week — tap to jump to Personal Records.
            Shows only auto-detected (source='workout') PRs in last 7d.
            Specific copy at N=1; generic at N>=2. */}
        {newPrs.length > 0 && (
          <TouchableOpacity
            onPress={() => router.push('/(tabs)/progress')}
            activeOpacity={0.85}
            style={styles.newPrsPill}
          >
            <Ionicons name="trophy" size={18} color={Colors.primary} />
            <Text style={styles.newPrsText} numberOfLines={1}>
              {newPrs.length === 1
                ? `1 new PR · ${newPrs[0].display_name} · ${formatPRValue(newPrs[0].value, newPrs[0].unit)}`
                : `${newPrs.length} new PRs this week`}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
          </TouchableOpacity>
        )}

        {/* Rest Day Card */}
        {isRestDay && (
          <View style={styles.restDayCard}>
            <Ionicons name="bed-outline" size={48} color={Colors.primary} />
            <Text style={styles.restDayTitle}>Rest day</Text>
            <Text style={styles.restDayText}>Recover and come back stronger.</Text>
            <Text style={styles.restDayTip}>Hydrate, stretch, and get quality sleep.</Text>
          </View>
        )}

        {/* Workout Card */}
        {selectedWorkout && (
          <>
            <Card variant="highlight" style={styles.workoutCard}>
              <View style={styles.workoutCardHeader}>
                <Text style={styles.workoutTitle}>{selectedWorkout.title}</Text>
                <View style={[styles.intensityBadge, { backgroundColor: zoneColors[selectedWorkout.intensity_zone] || Colors.recoveryYellow }]}>
                  <Text style={styles.intensityText}>{capitalize(selectedWorkout.intensity_zone)}</Text>
                </View>
              </View>
              <View style={styles.workoutMeta}>
                <View style={styles.metaItem}>
                  <Text style={styles.metaValue}>{selectedWorkout.estimated_duration}</Text>
                  <Text style={styles.metaLabel}>min</Text>
                </View>
                <View style={styles.metaDivider} />
                <View style={styles.metaItem}>
                  <Text style={styles.metaValue}>{selectedWorkout.exercises.length}</Text>
                  <Text style={styles.metaLabel}>exercises</Text>
                </View>
                <View style={styles.metaDivider} />
                <View style={styles.metaItem}>
                  <Text style={styles.metaValue}>{capitalize(selectedWorkout.type)}</Text>
                  <Text style={styles.metaLabel}>type</Text>
                </View>
              </View>
              {swapsNeeded > 0 && (
                <Text style={styles.swapHint}>
                  {swapsNeeded === 1 ? '1 equipment swap suggested' : `${swapsNeeded} equipment swaps suggested`}
                </Text>
              )}
            </Card>

            {/* Covered by Strava — run already imported for this date */}
            {coveredRun && (
              <View style={styles.coveredCard}>
                <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.coveredTitle}>Covered by Strava</Text>
                  <Text style={styles.coveredMeta}>
                    {coveredRun.name} · {formatRunMeta(coveredRun.distance_meters, coveredRun.moving_time_seconds)}
                    {coveredRun.average_heartrate ? ` · ${Math.round(coveredRun.average_heartrate)} bpm` : ''}
                  </Text>
                </View>
              </View>
            )}

            {/* Exercises */}
            <Text style={styles.sectionTitle}>Exercises</Text>
            {annotatedWorkout?.exercises.map((exercise, index) => (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                index={index}
                isActive={isViewingToday && index === activeExerciseIndex}
                annotation={exercise.annotation}
              />
            ))}

            {/* Start button — only on today's workout, only if not skipped */}
            {isViewingToday && !selectedWorkout.is_completed && selectedWorkout.status !== 'skipped' && (
              <Button
                title="Start workout"
                onPress={() =>
                  router.push({
                    pathname: '/workout-session',
                    params: { workoutId: selectedWorkout.id },
                  })
                }
                size="lg"
                style={{ marginTop: Spacing.lg, marginBottom: Spacing.sm }}
              />
            )}

            {/* Skip / Undo skip — for today only, never on past or future preview.
                Plan-edit affordance per the v1 contract: workouts are read-only
                except for same-week swap (on plan tab) and skip (here). */}
            {isViewingToday && !selectedWorkout.is_completed && (
              <Button
                title={selectedWorkout.status === 'skipped' ? 'Undo skip' : 'Skip this workout'}
                variant="ghost"
                size="md"
                style={{ marginBottom: Spacing.lg }}
                onPress={() => {
                  const isSkipped = selectedWorkout.status === 'skipped';
                  if (isSkipped) {
                    setWorkoutStatus(selectedWorkout.id, 'pending').then(() =>
                      Promise.all([refreshPlan(), refreshCurrentView()])
                    );
                    return;
                  }
                  Alert.alert(
                    'Skip this workout?',
                    "We'll mark it as skipped — no log recorded. You can undo until the day passes.",
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Skip',
                        style: 'destructive',
                        onPress: () =>
                          setWorkoutStatus(selectedWorkout.id, 'skipped').then(() =>
                            Promise.all([refreshPlan(), refreshCurrentView()])
                          ),
                      },
                    ]
                  );
                }}
              />
            )}

            {isViewingToday && selectedWorkout.is_completed && (
              <View style={styles.completedCard}>
                <Ionicons name="checkmark-circle" size={44} color={Colors.primary} />
                <Text style={styles.completedText}>Done</Text>
                <Text style={styles.completedSub}>Workout complete</Text>
              </View>
            )}
          </>
        )}

      </ScrollView>

      {/* Week Overview Modal */}
      <WeekOverviewModal
        visible={weekOverviewVisible}
        onClose={() => setWeekOverviewVisible(false)}
        weekNumber={week.number}
        totalWeeks={week.total}
        phase={week.phase}
        startDate={week.start_date}
        workouts={weekData!.workouts}
        onSelectDay={setSelectedDayNumber}
      />

    </SafeAreaView>
  );
}

function getFirstName(fullName: string | null | undefined, email: string | null | undefined): string {
  if (fullName) {
    const first = String(fullName).split(' ')[0];
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  }
  if (email) {
    const handle = String(email).split('@')[0];
    return handle.charAt(0).toUpperCase() + handle.slice(1).toLowerCase();
  }
  return 'there';
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.md },

  // States
  centerState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  stateTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.semibold, marginTop: Spacing.lg },
  stateText: { color: Colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22 },

  // Top bar — avatar (left), calendar icon (right)
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xs,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 34, height: 34, borderRadius: 17 },
  avatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.black,
  },
  calendarIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  // Week header
  weekHeader: { alignItems: 'center', marginBottom: Spacing.xs, marginTop: Spacing.xs },
  weekHeaderLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.medium,
  },
  weekHeaderNumber: {
    color: Colors.text,
    fontWeight: FontWeight.semibold,
  },
  weekHeaderTotal: {
    color: Colors.textSecondary,
  },

  // Greeting
  greeting: { marginTop: Spacing.lg, marginBottom: Spacing.md },
  greetingMain: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.3,
  },
  greetingAccent: {
    width: 0,
    height: 0,
  },
  greetingSub: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    marginTop: Spacing.xs,
  },

  // New-PRs pill (auto-detect celebration, links to Activities tab)
  newPrsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.full,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    marginTop: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primaryMuted,
  },
  newPrsText: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    flex: 1,
    letterSpacing: -0.1,
  },

  // Workout card
  workoutCard: { marginTop: Spacing.md, marginBottom: Spacing.sm },
  swapHint: {
    color: Colors.recoveryYellow,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    marginTop: Spacing.sm,
  },
  coveredCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderLeftWidth: 3,
    borderLeftColor: Colors.success,
    padding: Spacing.md,
    marginTop: Spacing.md,
  },
  coveredTitle: {
    color: Colors.success,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },
  coveredMeta: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 1,
  },
  workoutCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  workoutTitle: {
    flex: 1,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.semibold,
  },
  intensityBadge: {
    paddingVertical: 4,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: BorderRadius.full,
  },
  intensityText: {
    color: Colors.black,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
  },
  workoutMeta: { flexDirection: 'row', alignItems: 'center' },
  metaItem: { flex: 1, alignItems: 'center' },
  metaValue: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.semibold },
  metaLabel: { color: Colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.regular, marginTop: 2 },
  metaDivider: { width: 1, height: 24, backgroundColor: Colors.border },

  // Exercises
  sectionTitle: { color: Colors.textSecondary, fontSize: FontSize.body, fontWeight: FontWeight.medium, marginBottom: Spacing.sm, marginTop: Spacing.md },

  // Completed
  completedCard: { alignItems: 'center', paddingVertical: Spacing.lg, marginTop: Spacing.sm, marginBottom: Spacing.xl },
  completedText: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.semibold, marginTop: Spacing.sm },
  completedSub: { color: Colors.textSecondary, fontSize: FontSize.body, marginTop: 4 },

  // Rest day
  restDayCard: { alignItems: 'center', paddingVertical: Spacing.xl, marginTop: Spacing.lg },
  restDayTitle: { color: Colors.text, fontSize: FontSize.title, fontWeight: FontWeight.bold, letterSpacing: -0.3, marginTop: Spacing.md },
  restDayText: { color: Colors.textSecondary, fontSize: FontSize.bodyLarge, marginTop: Spacing.sm },
  restDayTip: { color: Colors.textMuted, fontSize: FontSize.body, marginTop: Spacing.sm },

  // Modal
});
