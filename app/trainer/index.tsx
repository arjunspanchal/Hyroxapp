import React, { useCallback, useState } from 'react';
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
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';
import { useTrainerClients, useSentInvitations, type TrainerClient } from '../../src/hooks/useTrainer';

function formatRelativeDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((d.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 0) return `${Math.abs(days)}d ago`;
  if (days < 14) return `in ${days}d`;
  const weeks = Math.round(days / 7);
  if (weeks < 12) return `in ${weeks}w`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function TrainerDashboard() {
  const { clients, loading, refresh } = useTrainerClients();
  const { invites: sentInvites } = useSentInvitations();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  }, [refresh]);

  const pendingInviteCount = sentInvites.filter((i) => i.status === 'pending').length;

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
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Trainer</Text>
          <Text style={styles.headerSub}>{clients.length} active · {pendingInviteCount} pending</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/trainer/invite')}
          style={styles.headerCta}
          activeOpacity={0.85}
        >
          <Ionicons name="person-add" size={16} color={Colors.black} />
          <Text style={styles.headerCtaText}>Invite</Text>
        </TouchableOpacity>
      </View>

      {loading && clients.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
        >
          {clients.length === 0 ? (
            <EmptyState />
          ) : (
            <>
              {clients.map((c) => (
                <ClientCard key={c.client_id} client={c} />
              ))}
            </>
          )}

          {pendingInviteCount > 0 && (
            <TouchableOpacity
              style={styles.pendingCard}
              onPress={() => router.push('/trainer/invitations')}
              activeOpacity={0.85}
            >
              <Ionicons name="mail-outline" size={20} color={Colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.pendingTitle}>
                  {pendingInviteCount} {pendingInviteCount === 1 ? 'invite' : 'invites'} pending
                </Text>
                <Text style={styles.pendingMeta}>Tap to view + share codes</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function ClientCard({ client }: { client: TrainerClient }) {
  const name = client.profile?.full_name || 'Unnamed athlete';
  const initial = name.charAt(0).toUpperCase();
  const week = client.plan?.current_week;
  const total = client.plan?.total_weeks;
  const phase = client.plan?.current_phase;
  const raceDate = client.profile?.race_date ?? client.plan?.race_date;

  return (
    <TouchableOpacity
      style={styles.clientCard}
      onPress={() =>
        router.push({ pathname: '/trainer/client/[id]', params: { id: client.client_id } })
      }
      activeOpacity={0.85}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarLetter}>{initial}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.clientName} numberOfLines={1}>{name}</Text>
        <Text style={styles.clientMeta} numberOfLines={1}>
          {week && total ? `Wk ${week}/${total}` : 'No plan'}
          {phase ? ` · ${phase}` : ''}
          {raceDate ? ` · race ${formatRelativeDate(raceDate)}` : ''}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
    </TouchableOpacity>
  );
}

function EmptyState() {
  return (
    <View style={styles.emptyState}>
      <Ionicons name="people-outline" size={56} color={Colors.primary} />
      <Text style={styles.emptyTitle}>No clients yet</Text>
      <Text style={styles.emptyText}>
        Invite a Hyrox athlete by email. They get a code, enter it in Arcus, and you'll see their plan progress, PRs, and race countdowns.
      </Text>
      <TouchableOpacity
        style={styles.emptyCta}
        onPress={() => router.push('/trainer/invite')}
        activeOpacity={0.85}
      >
        <Ionicons name="person-add" size={18} color={Colors.black} />
        <Text style={styles.emptyCtaText}>Invite your first athlete</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.sm,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2 },
  headerSub: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  headerCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    marginRight: Spacing.sm,
  },
  headerCtaText: { color: Colors.black, fontSize: FontSize.caption, fontWeight: FontWeight.bold, letterSpacing: 0.5 },

  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  clientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xs + 2,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarLetter: { color: Colors.primary, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.black },
  clientName: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold, letterSpacing: -0.1 },
  clientMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },

  pendingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  pendingTitle: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  pendingMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },

  emptyState: { alignItems: 'center', paddingVertical: Spacing.xl, paddingHorizontal: Spacing.md, gap: Spacing.sm },
  emptyTitle: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold, marginTop: Spacing.xs },
  emptyText: { color: Colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', lineHeight: 22 },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.md,
  },
  emptyCtaText: { color: Colors.black, fontSize: FontSize.body, fontWeight: FontWeight.bold },
});
