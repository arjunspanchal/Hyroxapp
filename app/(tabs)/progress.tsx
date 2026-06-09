import React, { useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../../src/components/AppHeader';
import { PRCategoryCard } from '../../src/components/PRCategoryCard';
import { formatPRValue } from '../../src/components/PRRow';
import { useActivities } from '../../src/hooks/useActivities';
import { usePRs } from '../../src/hooks/usePRs';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
} from '../../src/lib/constants';
import type {
  PRCategoryKey,
  PRCategoryOverview,
  PRDefinitionOverview,
} from '../../src/types';

// ── helpers ────────────────────────────────────────────────────────────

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

/**
 * For a category, find the most recently achieved PR across all
 * definitions and format it as "Display · Value". Returns null when
 * no definitions in the category have a current record.
 */
function bestRecentLabel(cat: PRCategoryOverview): string | null {
  let best: { def: PRDefinitionOverview; date: string } | null = null;
  for (const def of cat.definitions) {
    if (!def.current) continue;
    if (!best || def.current.achieved_on > best.date) {
      best = { def, date: def.current.achieved_on };
    }
  }
  if (!best) return null;
  return `${best.def.display_name} · ${formatPRValue(best.def.current!.value, best.def.unit)}`;
}

// ── screen ─────────────────────────────────────────────────────────────

export default function ActivitiesScreen() {
  const { activities, loading: activitiesLoading, refresh: refreshActivities } = useActivities();
  const { library, loading: prsLoading, refresh: refreshPRs } = usePRs();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshActivities?.(), refreshPRs()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshActivities, refreshPRs]);

  const totalPRsAcrossLibrary = useMemo(() => {
    if (!library) return 0;
    let n = 0;
    for (const cat of library.categories) {
      for (const def of cat.definitions) {
        if (def.current) n++;
      }
    }
    return n;
  }, [library]);

  const wholeLibraryEmpty = library && totalPRsAcrossLibrary === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader title="Activities" />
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
        {/* Recent activity */}
        <SectionHeader title="Recent activity" />
        {activitiesLoading && activities.length === 0 ? (
          <View style={styles.loading}>
            <ActivityIndicator color={Colors.primary} size="small" />
          </View>
        ) : activities.length === 0 ? (
          <Text style={styles.emptyText}>
            No completed workouts yet. Finish a session to see it here.
          </Text>
        ) : (
          <View style={styles.activityList}>
            {activities.slice(0, 8).map((a) => (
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

        {/* Personal Records */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Personal Records</Text>
          {library && totalPRsAcrossLibrary > 0 && (
            <TouchableOpacity
              onPress={() => router.push('/add-pr')}
              style={styles.addInline}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={18} color={Colors.primary} />
              <Text style={styles.addInlineText}>Add</Text>
            </TouchableOpacity>
          )}
        </View>
        {prsLoading && !library ? (
          <View style={styles.loading}>
            <ActivityIndicator color={Colors.primary} size="small" />
          </View>
        ) : wholeLibraryEmpty ? (
          <PREmptyState />
        ) : (
          <View style={styles.prGrid}>
            {library?.categories.map((cat) => {
              const recordCount = cat.definitions.reduce(
                (n, def) => (def.current ? n + 1 : n),
                0
              );
              return (
                <PRCategoryCard
                  key={cat.category}
                  category={cat.category}
                  recordCount={recordCount}
                  totalDefinitions={cat.definitions.length}
                  bestRecentLabel={bestRecentLabel(cat)}
                  onPress={() =>
                    router.push({ pathname: '/pr-category/[name]', params: { name: cat.category } })
                  }
                />
              );
            })}
          </View>
        )}

        {/* Progress charts — deferred to v1.1 */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Progress charts</Text>
        </View>
        <View style={styles.comingSoon}>
          <Ionicons name="analytics-outline" size={28} color={Colors.textMuted} />
          <Text style={styles.comingSoonTitle}>Coming soon</Text>
          <Text style={styles.comingSoonText}>
            Weekly volume, training load, and PR trends over time.
          </Text>
        </View>

        <View style={{ height: Spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

function PREmptyState() {
  const press = (category: PRCategoryKey) =>
    router.push({ pathname: '/add-pr', params: { category } });
  return (
    <View style={styles.emptyCard}>
      <Ionicons name="trophy-outline" size={32} color={Colors.primary} />
      <Text style={styles.emptyTitle}>Track your PRs</Text>
      <Text style={styles.emptySubtitle}>
        Log your fastest times and heaviest lifts. They power pace targets and progress signals.
      </Text>
      <View style={styles.emptyButtons}>
        {(['running', 'station', 'strength'] as PRCategoryKey[]).map((cat) => (
          <TouchableOpacity
            key={cat}
            style={styles.emptyButton}
            onPress={() => press(cat)}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={16} color={Colors.primary} />
            <Text style={styles.emptyButtonText}>
              Add {cat.charAt(0).toUpperCase() + cat.slice(1)} PR
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  },
  sectionTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
  },
  addInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  addInlineText: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },

  // Recent activity
  loading: { paddingVertical: Spacing.md, alignItems: 'center' },
  emptyText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontStyle: 'italic',
    paddingVertical: Spacing.md,
    textAlign: 'center',
  },
  activityList: { marginBottom: Spacing.md },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
    marginBottom: 4,
  },
  activityIcon: { marginRight: Spacing.sm },
  activityInfo: { flex: 1 },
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

  // PR section
  prGrid: { marginBottom: Spacing.md },

  // PR empty state
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyTitle: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
    marginTop: Spacing.xs,
  },
  emptySubtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: Spacing.sm,
  },
  emptyButtons: { width: '100%', gap: 6 },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: Colors.primaryMuted,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 2,
  },
  emptyButtonText: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },

  // Progress charts placeholder
  comingSoon: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md + 8,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    gap: 4,
    marginBottom: Spacing.sm,
  },
  comingSoonTitle: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
  },
  comingSoonText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    textAlign: 'center',
    lineHeight: 18,
  },
});
