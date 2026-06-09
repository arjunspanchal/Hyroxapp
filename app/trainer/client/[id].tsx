import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../../src/lib/constants';
import { useClientDetail, useTrainerClients } from '../../../src/hooks/useTrainer';
import { api } from '../../../src/lib/api';

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatTime(seconds: number | null): string {
  if (!seconds) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function ClientDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const clientId = typeof params.id === 'string' ? params.id : null;
  const { detail, loading, error, refresh } = useClientDetail(clientId);
  const { clients, refresh: refreshClients } = useTrainerClients();

  const relationship = clients.find((c) => c.client_id === clientId);

  const handleRevoke = () => {
    if (!relationship) return;
    Alert.alert(
      'Remove athlete?',
      "You'll lose access to their training data. They can re-add you via a new invite.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/api/trainer/relationships/${relationship.relationship_id}`);
              await refreshClients();
              router.back();
            } catch (e: any) {
              Alert.alert('Could not remove', e?.message ?? 'Try again.');
            }
          },
        },
      ]
    );
  };

  const p = detail?.profile;
  const plan = detail?.plan;
  const name = p?.full_name ?? 'Athlete';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{name}</Text>
        <TouchableOpacity
          onPress={handleRevoke}
          style={styles.headerBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color={Colors.text} />
        </TouchableOpacity>
      </View>

      {loading && !detail ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.centerState}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={refresh} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : !detail ? null : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Hero */}
          <View style={styles.hero}>
            <View style={styles.avatar}>
              <Text style={styles.avatarLetter}>{name.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.heroName}>{name}</Text>
            <Text style={styles.heroSub}>
              {p?.experience_level ?? '—'} · {p?.division ?? '—'}
            </Text>
          </View>

          {/* Race */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Next race</Text>
            <View style={styles.raceCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.raceName}>{p?.race_name ?? 'Not scheduled'}</Text>
                <Text style={styles.raceDate}>{formatDate(p?.race_date)}</Text>
              </View>
              {p?.race_date && (
                <View style={styles.countdown}>
                  <Text style={styles.countdownNum}>
                    {Math.max(0, Math.round((new Date(p.race_date).getTime() - Date.now()) / 86400000))}d
                  </Text>
                  <Text style={styles.countdownLabel}>to go</Text>
                </View>
              )}
            </View>
          </View>

          {/* Plan progression */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Training plan</Text>
            {plan ? (
              <View style={styles.planCard}>
                <View style={styles.planTopRow}>
                  <Text style={styles.planWeek}>Week {plan.current_week} / {plan.total_weeks}</Text>
                  <View style={styles.phaseBadge}>
                    <Text style={styles.phaseBadgeText}>{plan.current_phase}</Text>
                  </View>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${(plan.current_week / plan.total_weeks) * 100}%` }]} />
                </View>
                <Text style={styles.planMeta}>Started {formatDate(plan.start_date)}</Text>
              </View>
            ) : (
              <Text style={styles.emptyText}>No active plan</Text>
            )}
          </View>

          {/* Quick stats */}
          <View style={styles.statRow}>
            <StatTile label="DAYS/WK" value={p?.days_per_week ? String(p.days_per_week) : '—'} />
            <StatTile label="PRs" value={String(detail.pr_total)} />
            <StatTile
              label="500m ROW"
              value={p?.row_500m_seconds ? formatTime(p.row_500m_seconds) : '—'}
            />
          </View>

          {/* Recent logs */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Recent workouts ({detail.recent_logs.length})</Text>
            {detail.recent_logs.length === 0 ? (
              <Text style={styles.emptyText}>No completed workouts yet</Text>
            ) : (
              detail.recent_logs.map((log: any) => (
                <View key={log.id} style={styles.logRow}>
                  <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logDate}>
                      {new Date(log.completed_at).toLocaleDateString('en-GB', {
                        day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
                      })}
                    </Text>
                    {log.notes && <Text style={styles.logNotes} numberOfLines={1}>{log.notes}</Text>}
                  </View>
                  {log.duration_seconds && (
                    <Text style={styles.logDuration}>{formatTime(log.duration_seconds)}</Text>
                  )}
                  {log.perceived_effort && (
                    <View style={styles.rpePill}>
                      <Text style={styles.rpePillText}>RPE {log.perceived_effort}</Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>

          {/* Trainer note: read-only access */}
          <View style={styles.footerNote}>
            <Ionicons name="lock-closed-outline" size={14} color={Colors.textMuted} />
            <Text style={styles.footerNoteText}>
              Read-only access. You see what your athlete sees. Messaging + workout assignment in v1.1.
            </Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2, flex: 1, textAlign: 'center' },

  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm },
  errorText: { color: Colors.error, fontSize: FontSize.body, textAlign: 'center', padding: Spacing.md },
  retryBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.full,
  },
  retryText: { color: Colors.black, fontWeight: FontWeight.bold },

  hero: { alignItems: 'center', paddingVertical: Spacing.md, gap: Spacing.xs },
  avatar: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarLetter: { color: Colors.primary, fontSize: FontSize.title, fontWeight: FontWeight.black },
  heroName: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, marginTop: Spacing.xs },
  heroSub: { color: Colors.textSecondary, fontSize: FontSize.caption, textTransform: 'capitalize' },

  section: { marginTop: Spacing.md },
  sectionLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: Spacing.xs + 2,
  },

  raceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  raceName: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  raceDate: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  countdown: { alignItems: 'flex-end' },
  countdownNum: { color: Colors.primary, fontSize: FontSize.heading, fontWeight: FontWeight.black, fontVariant: ['tabular-nums'] },
  countdownLabel: { color: Colors.textMuted, fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: -2 },

  planCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  planTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planWeek: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  phaseBadge: {
    backgroundColor: Colors.primaryMuted,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: BorderRadius.sm,
  },
  phaseBadgeText: { color: Colors.primary, fontSize: 10, fontWeight: FontWeight.extrabold, letterSpacing: 1.2, textTransform: 'uppercase' },
  progressTrack: {
    height: 6,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 3 },
  planMeta: { color: Colors.textMuted, fontSize: FontSize.caption },

  statRow: { flexDirection: 'row', gap: Spacing.xs + 2, marginTop: Spacing.md },
  stat: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  statValue: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
    letterSpacing: 0.5,
  },

  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 2,
    marginBottom: 4,
  },
  logDate: { color: Colors.text, fontSize: FontSize.caption, fontWeight: FontWeight.semibold },
  logNotes: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  logDuration: { color: Colors.textSecondary, fontSize: FontSize.caption, fontVariant: ['tabular-nums'] },
  rpePill: {
    backgroundColor: Colors.surfaceLight,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: BorderRadius.sm,
  },
  rpePillText: { color: Colors.textSecondary, fontSize: 9, fontWeight: FontWeight.bold, letterSpacing: 0.5 },

  emptyText: { color: Colors.textMuted, fontSize: FontSize.caption, fontStyle: 'italic', textAlign: 'center', paddingVertical: Spacing.md },

  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.sm,
  },
  footerNoteText: { color: Colors.textMuted, fontSize: FontSize.caption, flex: 1, lineHeight: 16 },
});
