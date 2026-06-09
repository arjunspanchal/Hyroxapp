import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';
import { useUserPreferences, type UpcomingRace } from '../src/hooks/useUserPreferences';
import { useProfile } from '../src/hooks/useProfile';

function daysUntil(iso: string): number {
  const target = new Date(iso + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function RacesScreen() {
  const { profile } = useProfile();
  const { prefs, update, loading } = useUserPreferences();
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Compose unified list: profile.race_date (primary, anchored to active plan)
  // + prefs.upcoming_races (additional queued races). Sort by date asc.
  const allRaces = useMemo<UpcomingRace[]>(() => {
    const list: UpcomingRace[] = [];
    if (profile?.race_date) {
      list.push({
        id: 'primary',
        name: profile.race_name ?? 'Your race',
        date: profile.race_date,
        city: null,
        division: (profile as any)?.division ?? null,
        role: 'primary',
      });
    }
    for (const r of prefs.upcoming_races ?? []) {
      list.push({ ...r, role: 'upcoming' });
    }
    return list.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
  }, [profile, prefs.upcoming_races]);

  const handleRemove = (race: UpcomingRace) => {
    if (race.role === 'primary') {
      Alert.alert(
        'Edit your primary race',
        'This race anchors your training plan. Edit it from Race Details, or assign a new plan to a different race.'
      );
      return;
    }
    Alert.alert('Remove race?', `${race.name} on ${formatDate(race.date)} will be removed from your list.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setRemovingId(race.id);
          try {
            const next = (prefs.upcoming_races ?? []).filter((r) => r.id !== race.id);
            await update({ upcoming_races: next });
          } catch (e: any) {
            Alert.alert('Could not remove', e?.message ?? 'Try again.');
          } finally {
            setRemovingId(null);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Races</Text>
        <TouchableOpacity
          onPress={() => router.push('/race-form')}
          style={styles.headerBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="add" size={26} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : allRaces.length === 0 ? (
        <View style={styles.centerState}>
          <Ionicons name="trophy-outline" size={48} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No races scheduled</Text>
          <Text style={styles.emptyText}>Add your next Hyrox to anchor your training.</Text>
          <TouchableOpacity
            onPress={() => router.push('/race-form')}
            style={styles.addCta}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={18} color={Colors.black} />
            <Text style={styles.addCtaText}>Add race</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {allRaces.map((race) => {
            const days = daysUntil(race.date);
            const past = days < 0;
            return (
              <View key={race.id} style={[styles.raceCard, past && styles.raceCardPast]}>
                {race.role === 'primary' && (
                  <View style={styles.primaryBadge}>
                    <Text style={styles.primaryBadgeText}>YOUR PLAN'S RACE</Text>
                  </View>
                )}
                <View style={styles.raceTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.raceName} numberOfLines={1}>
                      {race.name}
                    </Text>
                    <Text style={styles.raceMeta}>
                      {formatDate(race.date)}
                      {race.city ? ` · ${race.city}` : ''}
                      {race.division ? ` · ${race.division}` : ''}
                    </Text>
                  </View>
                  <View style={styles.countdown}>
                    <Text style={[styles.countdownNum, past && styles.countdownPast]}>
                      {past ? `${Math.abs(days)}d` : `${days}d`}
                    </Text>
                    <Text style={styles.countdownLabel}>
                      {past ? 'ago' : days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'to go'}
                    </Text>
                  </View>
                </View>

                <View style={styles.raceActions}>
                  {race.role === 'primary' ? (
                    <>
                      <TouchableOpacity
                        onPress={() => router.push('/profile-edit')}
                        style={styles.actionBtn}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="pencil-outline" size={14} color={Colors.text} />
                        <Text style={styles.actionBtnText}>Edit date</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => router.push('/race-input')}
                        style={styles.actionBtn}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="analytics-outline" size={14} color={Colors.text} />
                        <Text style={styles.actionBtnText}>Add race result</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity
                      onPress={() =>
                        router.push({ pathname: '/race-form', params: { id: race.id } })
                      }
                      style={styles.actionBtn}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="pencil-outline" size={14} color={Colors.text} />
                      <Text style={styles.actionBtnText}>Edit</Text>
                    </TouchableOpacity>
                  )}
                  {race.role !== 'primary' && (
                    <TouchableOpacity
                      onPress={() => handleRemove(race)}
                      style={[styles.actionBtn, styles.actionBtnDanger]}
                      activeOpacity={0.7}
                      disabled={removingId === race.id}
                    >
                      <Ionicons name="trash-outline" size={14} color={Colors.error} />
                      <Text style={[styles.actionBtnText, { color: Colors.error }]}>Remove</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })}

          {/* Race playbook CTA — visible if any race is upcoming */}
          {allRaces.some((r) => daysUntil(r.date) >= 0) && (
            <TouchableOpacity
              style={styles.playbookCta}
              onPress={() => router.push('/race-playbook')}
              activeOpacity={0.85}
            >
              <Ionicons name="book-outline" size={20} color={Colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.playbookCtaTitle}>Race playbook</Text>
                <Text style={styles.playbookCtaText}>
                  Race-week taper, race-day morning, pacing prediction, recovery.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          )}

          <View style={styles.helperCard}>
            <Ionicons name="information-circle-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.helperText}>
              Your training plan anchors to the primary race (the one marked YOUR PLAN'S RACE). Additional races stay on your calendar for awareness — when one of them gets closer, you can re-anchor your plan to it from Race Details.
            </Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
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
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
  },
  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },

  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.sm },
  emptyTitle: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold, marginTop: Spacing.xs },
  emptyText: { color: Colors.textSecondary, fontSize: FontSize.body, textAlign: 'center' },
  addCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.md,
  },
  addCtaText: { color: Colors.black, fontSize: FontSize.body, fontWeight: FontWeight.bold },

  raceCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  raceCardPast: { opacity: 0.5 },
  primaryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primaryMuted,
    paddingVertical: 2,
    paddingHorizontal: Spacing.xs + 2,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.sm,
  },
  primaryBadgeText: { color: Colors.primary, fontSize: 9, fontWeight: FontWeight.extrabold, letterSpacing: 1.5 },
  raceTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  raceName: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold, letterSpacing: -0.2 },
  raceMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  countdown: { alignItems: 'flex-end' },
  countdownNum: {
    color: Colors.primary,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  countdownPast: { color: Colors.textMuted },
  countdownLabel: { color: Colors.textMuted, fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: -2 },
  raceActions: { flexDirection: 'row', gap: Spacing.xs, marginTop: Spacing.sm },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.surfaceLight,
  },
  actionBtnDanger: { backgroundColor: 'rgba(239, 68, 68, 0.12)' },
  actionBtnText: { color: Colors.text, fontSize: FontSize.caption, fontWeight: FontWeight.semibold },

  helperCard: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.md,
    alignItems: 'flex-start',
  },
  helperText: { color: Colors.textSecondary, fontSize: FontSize.caption, lineHeight: 18, flex: 1 },

  playbookCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.sm,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  playbookCtaTitle: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  playbookCtaText: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2, lineHeight: 16 },
});
