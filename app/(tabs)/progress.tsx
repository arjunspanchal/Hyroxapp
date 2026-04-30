import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { AppHeader } from '../../src/components/AppHeader';
import { useRaceAnalysis } from '../../src/hooks/useRaceAnalysis';
import { useProgress } from '../../src/hooks/useProgress';
import { usePersonalBests } from '../../src/hooks/usePersonalBests';
import { useActivities } from '../../src/hooks/useActivities';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
} from '../../src/lib/constants';
import type { RaceBucket } from '../../src/types';

const BUCKET_CONFIG: Record<RaceBucket, { label: string; color: string }> = {
  critical: { label: 'Critical', color: Colors.error },
  needs_work: { label: 'Needs work', color: Colors.recoveryYellow },
  strong: { label: 'Strong', color: Colors.success },
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatDuration(seconds: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatActivityDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const dayStart = new Date(d);
  dayStart.setHours(0, 0, 0, 0);

  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (dayStart.getTime() === today.getTime()) return `Today · ${time}`;
  if (dayStart.getTime() === yesterday.getTime()) return `Yesterday · ${time}`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ` · ${time}`;
}

function formatPB(pb: {
  best_reps: number | null;
  best_weight: string | null;
  best_duration_seconds: number | null;
}): string {
  const parts: string[] = [];
  if (pb.best_reps != null) parts.push(`${pb.best_reps}r`);
  if (pb.best_weight) parts.push(pb.best_weight);
  if (pb.best_duration_seconds != null) parts.push(formatTime(pb.best_duration_seconds));
  return parts.length > 0 ? parts.join(' · ') : '—';
}

export default function ProgressScreen() {
  const { race, analysis, loading: raceLoading } = useRaceAnalysis();
  const { stats, loading: statsLoading } = useProgress();
  const { bests, loading: bestsLoading } = usePersonalBests();
  const { activities, loading: activitiesLoading } = useActivities();

  const hasRace = race !== null && analysis.length > 0;

  // Find max volume to scale bar heights
  const maxVolume = Math.max(1, ...(stats?.weeklyVolume.map((d) => d.count) || [0]));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader title="Activities" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Progress</Text>

        {/* Stats Grid */}
        {statsLoading && !stats ? (
          <View style={styles.statsLoading}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : (
          <View style={styles.statsGrid}>
            <Card style={styles.statCard}>
              <Text style={styles.statValue}>{stats?.totalWorkouts || 0}</Text>
              <Text style={styles.statLabel}>Workouts</Text>
            </Card>
            <Card style={styles.statCard}>
              <Ionicons name="flame" size={20} color={Colors.primary} style={{ marginBottom: 4 }} />
              <Text style={styles.statValue}>{stats?.currentStreak || 0}</Text>
              <Text style={styles.statLabel}>Streak</Text>
            </Card>
            <Card style={styles.statCard}>
              <Text style={styles.statValue}>
                {stats?.thisWeekCompleted || 0}/{stats?.thisWeekTarget || 0}
              </Text>
              <Text style={styles.statLabel}>This week</Text>
            </Card>
            <Card style={styles.statCard}>
              <Text style={styles.statValue}>{stats?.longestStreak || 0}</Text>
              <Text style={styles.statLabel}>Best streak</Text>
            </Card>
          </View>
        )}

        {/* Weekly Volume */}
        <Card style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <Text style={styles.sectionTitle}>Weekly volume</Text>
            {stats?.currentWeekNumber ? (
              <Text style={styles.chartWeek}>Week {stats.currentWeekNumber}</Text>
            ) : null}
          </View>
          <View style={styles.barChart}>
            {(stats?.weeklyVolume || []).map((item, i) => {
              const barHeight = item.count > 0 ? (item.count / maxVolume) * 80 + 8 : 4;
              return (
                <View key={i} style={styles.barCol}>
                  <Text style={styles.barValue}>{item.count > 0 ? item.count : ''}</Text>
                  <View
                    style={[
                      styles.bar,
                      { height: barHeight, opacity: item.count > 0 ? 1 : 0.25 },
                    ]}
                  />
                  <Text style={styles.barLabel}>{item.day}</Text>
                </View>
              );
            })}
            {(!stats || stats.weeklyVolume.length === 0) && (
              <Text style={styles.emptyText}>No data yet</Text>
            )}
          </View>
        </Card>

        {/* Personal Bests Section */}
        <Text style={styles.sectionTitle}>Personal bests</Text>
        {bestsLoading && (
          <View style={styles.raceLoading}>
            <ActivityIndicator color={Colors.primary} size="small" />
          </View>
        )}
        {!bestsLoading && bests.length === 0 && (
          <Text style={styles.pbEmpty}>Complete workouts with logs to track your PBs.</Text>
        )}
        {!bestsLoading && bests.length > 0 && (
          <View style={styles.pbList}>
            {bests.map((pb) => (
              <View key={`${pb.station || pb.name}`} style={styles.pbRow}>
                <Text style={styles.pbIcon}>🏆</Text>
                <View style={styles.pbInfo}>
                  <Text style={styles.pbName} numberOfLines={1}>
                    {pb.station || pb.name}
                  </Text>
                  <Text style={styles.pbCount}>{pb.workout_count}× logged</Text>
                </View>
                <Text style={styles.pbValue}>{formatPB(pb)}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Completed Workouts Section */}
        <Text style={styles.sectionTitle}>Completed workouts</Text>
        {activitiesLoading && activities.length === 0 ? (
          <View style={styles.raceLoading}>
            <ActivityIndicator color={Colors.primary} size="small" />
          </View>
        ) : activities.length === 0 ? (
          <Text style={styles.pbEmpty}>No completed workouts yet. Finish a session to see it here.</Text>
        ) : (
          <View style={styles.activityList}>
            {activities.map((a) => (
              <View key={a.id} style={styles.activityRow}>
                <View style={styles.activityIcon}>
                  <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
                </View>
                <View style={styles.activityInfo}>
                  <Text style={styles.activityTitle} numberOfLines={1}>{a.title}</Text>
                  <Text style={styles.activityMeta} numberOfLines={1}>
                    {formatActivityDate(a.completed_at)}
                    {a.duration_seconds ? ` · ${formatDuration(a.duration_seconds)}` : ''}
                    {a.perceived_effort ? ` · RPE ${a.perceived_effort}` : ''}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Race Analysis Section */}
        <View style={styles.raceSection}>
          <View style={styles.raceSectionHeader}>
            <Text style={styles.sectionTitle}>Race analysis</Text>
            {hasRace && (
              <TouchableOpacity
                onPress={() => router.push('/race-input')}
                style={styles.updateButton}
                activeOpacity={0.7}
              >
                <Text style={styles.updateButtonText}>Update</Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
              </TouchableOpacity>
            )}
          </View>

          {raceLoading && (
            <View style={styles.raceLoading}>
              <ActivityIndicator color={Colors.primary} />
            </View>
          )}

          {!raceLoading && !hasRace && (
            <Card variant="accent" style={styles.emptyRaceCard}>
              <Ionicons name="trophy-outline" size={36} color={Colors.primary} />
              <Text style={styles.emptyRaceTitle}>No race data yet</Text>
              <Text style={styles.emptyRaceText}>
                Import your last HYROX race to unlock personalized weakness analysis and plan focus.
              </Text>
              <Button
                title="Add race result"
                onPress={() => router.push('/race-input')}
                size="md"
                style={{ marginTop: Spacing.md, alignSelf: 'stretch' }}
              />
            </Card>
          )}

          {!raceLoading && hasRace && race && (
            <>
              {/* Race summary */}
              <View style={styles.raceCard}>
                <Text style={styles.raceName}>{race.race_name}</Text>
                <Text style={styles.raceDate}>{race.race_date}</Text>
              </View>

              {/* Station performance list */}
              {analysis.map((item) => {
                const config = BUCKET_CONFIG[item.bucket];
                return (
                  <View key={item.station} style={styles.stationRow}>
                    <View style={[styles.stationBorder, { backgroundColor: config.color }]} />
                    <View style={styles.stationInfo}>
                      <Text style={styles.stationName}>{item.station}</Text>
                      <Text style={styles.stationTime}>{formatTime(item.time_seconds)}</Text>
                    </View>
                    <View style={[styles.trendBadge, { backgroundColor: config.color }]}>
                      <Text style={styles.trendText}>{config.label}</Text>
                    </View>
                  </View>
                );
              })}

              <TouchableOpacity
                onPress={() => router.push('/race-analysis')}
                style={styles.viewAnalysisButton}
                activeOpacity={0.85}
              >
                <Text style={styles.viewAnalysisText}>View full analysis</Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },
  title: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.3,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.md },
  statCard: {
    width: '48%' as any,
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  statValue: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 4,
  },

  statsLoading: { paddingVertical: Spacing.md, alignItems: 'center', marginBottom: Spacing.md },
  chartCard: { marginBottom: Spacing.md, padding: Spacing.md },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  chartWeek: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginBottom: Spacing.sm,
  },
  barChart: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 96,
    marginTop: Spacing.sm,
  },
  barCol: { alignItems: 'center', gap: 4 },
  barValue: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    minHeight: 14,
  },
  bar: { width: 22, backgroundColor: Colors.primary, borderRadius: BorderRadius.sm },
  barLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    flex: 1,
    textAlign: 'center',
  },

  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.medium,
    marginBottom: Spacing.sm,
  },

  // Race section
  raceSection: { marginTop: Spacing.sm },
  raceSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  updateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginBottom: Spacing.sm,
  },
  updateButtonText: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
  },
  raceLoading: {
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },

  // Empty state
  emptyRaceCard: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  emptyRaceTitle: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.black,
    letterSpacing: 1.5,
    marginTop: Spacing.xs,
    marginBottom: 2,
  },
  emptyRaceText: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    textAlign: 'center',
    lineHeight: 18,
  },

  // Race card
  raceCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 2,
    marginBottom: Spacing.sm,
    borderTopWidth: 2,
    borderTopColor: Colors.primary,
  },
  raceName: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.black,
  },
  raceDate: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },

  // Station rows
  stationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  stationBorder: { width: 3, borderRadius: 0, marginRight: Spacing.sm, minHeight: 28, alignSelf: 'stretch' },
  stationInfo: { flex: 1 },
  stationName: { color: Colors.text, fontSize: 13, fontWeight: FontWeight.bold },
  stationTime: { color: Colors.textSecondary, fontSize: 10, marginTop: 1 },
  trendBadge: { paddingVertical: 2, paddingHorizontal: Spacing.xs + 2, borderRadius: BorderRadius.sm },
  trendText: { color: Colors.black, fontSize: 9, fontWeight: FontWeight.extrabold, letterSpacing: 0.5 },

  // Personal Bests
  pbEmpty: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontStyle: 'italic',
    paddingVertical: Spacing.md,
    textAlign: 'center',
  },
  pbList: {
    marginBottom: Spacing.md,
  },
  pbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
    marginBottom: 4,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  pbIcon: {
    fontSize: 14,
    marginRight: Spacing.sm,
  },
  pbInfo: {
    flex: 1,
  },
  pbName: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: FontWeight.black,
    letterSpacing: 0.5,
  },
  pbCount: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: FontWeight.bold,
    marginTop: 1,
  },
  pbValue: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: FontWeight.black,
  },

  // Activities
  activityList: {
    marginBottom: Spacing.md,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
    marginBottom: 4,
  },
  activityIcon: {
    marginRight: Spacing.sm,
  },
  activityInfo: {
    flex: 1,
  },
  activityTitle: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: FontWeight.bold,
  },
  activityMeta: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },

  viewAnalysisButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    marginTop: Spacing.sm,
  },
  viewAnalysisText: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
  },
});
