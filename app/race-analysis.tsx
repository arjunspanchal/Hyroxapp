import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/Button';
import { Card } from '../src/components/Card';
import { api } from '../src/lib/api';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
} from '../src/lib/constants';
import type { RaceWithAnalysis, RaceAnalysis, RaceBucket } from '../src/types';

function formatTime(seconds: number): string {
  if (seconds === 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatTotalTime(seconds: number): string {
  if (!seconds) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatDelta(timeSeconds: number, benchmarkSeconds: number): string {
  const delta = timeSeconds - benchmarkSeconds;
  if (delta <= 0) {
    return `${formatTime(Math.abs(delta))} under target`;
  }
  return `+${formatTime(delta)} over target`;
}

const BUCKET_CONFIG: Record<RaceBucket, { label: string; color: string; bg: string }> = {
  critical: { label: 'CRITICAL', color: Colors.error, bg: Colors.error },
  needs_work: { label: 'NEEDS WORK', color: Colors.recoveryYellow, bg: Colors.recoveryYellow },
  strong: { label: 'STRONG', color: Colors.success, bg: Colors.success },
};

export default function RaceAnalysisScreen() {
  const [data, setData] = useState<RaceWithAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchLatest();
  }, []);

  const fetchLatest = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.get<RaceWithAnalysis>('/api/races/latest');
      setData(result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Race-analysis is a read-only post-race reflection screen in v1.
  // The "update plan to focus on weak stations" flow used the synthesis
  // stack and is gone. Rebasing the plan to a new race date lives on
  // profile-edit (PR 12) via PATCH /api/plans/active.
  const handleBack = () => {
    router.replace('/(tabs)/progress');
  };

  // Group analysis by bucket
  const critical = data?.analysis.filter((a) => a.bucket === 'critical') || [];
  const needsWork = data?.analysis.filter((a) => a.bucket === 'needs_work') || [];
  const strong = data?.analysis.filter((a) => a.bucket === 'strong') || [];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={26} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>RACE ANALYSIS</Text>
        <View style={styles.backButton} />
      </View>
      <View style={styles.headerDivider} />

      {loading && (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.stateText}>Analyzing...</Text>
        </View>
      )}

      {error && !loading && (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={64} color={Colors.error} />
          <Text style={styles.stateTitle}>ERROR</Text>
          <Text style={styles.stateText}>{error}</Text>
        </View>
      )}

      {!loading && data?.race && (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {/* Race Summary */}
          <Card variant="highlight" style={styles.summaryCard}>
            <Text style={styles.raceName}>{data.race.race_name}</Text>
            <Text style={styles.raceDate}>{data.race.race_date}</Text>
            {data.race.total_time > 0 && (
              <View style={styles.totalTimeRow}>
                <Text style={styles.totalTimeLabel}>TOTAL TIME</Text>
                <Text style={styles.totalTimeValue}>
                  {formatTotalTime(data.race.total_time)}
                </Text>
              </View>
            )}
          </Card>

          {/* Bucket Sections */}
          {critical.length > 0 && (
            <BucketSection
              title="CRITICAL"
              subtitle="Focus training here first"
              bucket="critical"
              items={critical}
            />
          )}

          {needsWork.length > 0 && (
            <BucketSection
              title="NEEDS WORK"
              subtitle="Room for improvement"
              bucket="needs_work"
              items={needsWork}
            />
          )}

          {strong.length > 0 && (
            <BucketSection
              title="STRONG"
              subtitle="Keep it up"
              bucket="strong"
              items={strong}
            />
          )}

          <Button
            title="Back to Progress"
            onPress={handleBack}
            variant="ghost"
            size="md"
            style={{ marginTop: Spacing.lg, marginBottom: Spacing.xxl }}
          />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function BucketSection({
  title,
  subtitle,
  bucket,
  items,
}: {
  title: string;
  subtitle: string;
  bucket: RaceBucket;
  items: RaceAnalysis[];
}) {
  const config = BUCKET_CONFIG[bucket];
  return (
    <View style={styles.bucketSection}>
      <View style={styles.bucketHeader}>
        <View style={[styles.bucketIndicator, { backgroundColor: config.bg }]} />
        <View>
          <Text style={[styles.bucketTitle, { color: config.color }]}>{title}</Text>
          <Text style={styles.bucketSub}>{subtitle}</Text>
        </View>
      </View>
      {items.map((item) => (
        <View key={item.station} style={styles.stationRow}>
          <View style={[styles.stationBorder, { backgroundColor: config.bg }]} />
          <View style={styles.stationContent}>
            <View style={styles.stationHeaderRow}>
              <Text style={styles.stationName}>{item.station}</Text>
              <Text style={styles.stationTime}>{formatTime(item.time_seconds)}</Text>
            </View>
            <Text style={styles.stationDelta}>
              {formatDelta(item.time_seconds, item.benchmark_seconds)}
              <Text style={styles.stationBenchmark}>
                {'   '}target {formatTime(item.benchmark_seconds)}
              </Text>
            </Text>
          </View>
        </View>
      ))}
    </View>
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
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.black,
    letterSpacing: 2,
  },
  headerDivider: { height: 1, backgroundColor: Colors.border },

  // States
  centerState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  stateTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    letterSpacing: 2,
    marginTop: Spacing.lg,
  },
  stateText: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },

  // Scroll
  scroll: {
    padding: Spacing.lg,
  },

  // Summary
  summaryCard: {
    marginBottom: Spacing.lg,
  },
  raceName: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    marginBottom: 2,
  },
  raceDate: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
  },
  totalTimeRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  totalTimeLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
  },
  totalTimeValue: {
    color: Colors.primary,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
  },

  // Bucket sections
  bucketSection: {
    marginBottom: Spacing.lg,
  },
  bucketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  bucketIndicator: {
    width: 4,
    height: 32,
  },
  bucketTitle: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.black,
    letterSpacing: 2,
  },
  bucketSub: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: 1,
  },
  stationRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
    overflow: 'hidden',
    minHeight: 60,
  },
  stationBorder: {
    width: 3,
  },
  stationContent: {
    flex: 1,
    padding: Spacing.md,
  },
  stationHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  stationName: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
  },
  stationTime: {
    color: Colors.primary,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
  },
  stationDelta: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
  },
  stationBenchmark: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
  },
});
