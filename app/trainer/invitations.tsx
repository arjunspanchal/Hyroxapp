import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';
import { useSentInvitations, type TrainerInvite } from '../../src/hooks/useTrainer';

const STATUS_META: Record<TrainerInvite['status'], { color: string; label: string }> = {
  pending:  { color: '#FBBF24', label: 'Pending' },
  accepted: { color: '#4ADE80', label: 'Accepted' },
  declined: { color: '#9CA3AF', label: 'Declined' },
  expired:  { color: '#9CA3AF', label: 'Expired' },
  revoked:  { color: '#9CA3AF', label: 'Revoked' },
};

export default function InvitationsScreen() {
  const { invites, loading, revoke } = useSentInvitations();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleShare = async (code: string) => {
    const text = `Your trainer wants to add you to their Hyrox roster on Arcus. Open the app and enter this code: ${code}`;
    try { await Share.share({ message: text }); } catch { /* cancel */ }
  };

  const handleCopy = async (code: string) => {
    await Clipboard.setStringAsync(code);
    Alert.alert('Code copied', code);
  };

  const handleRevoke = (invite: TrainerInvite) => {
    Alert.alert(
      'Revoke invite?',
      `The code ${invite.invite_code} will no longer work.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            setBusyId(invite.id);
            try { await revoke(invite.id); } finally { setBusyId(null); }
          },
        },
      ]
    );
  };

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
        <Text style={styles.headerTitle}>Invitations sent</Text>
        <TouchableOpacity
          onPress={() => router.push('/trainer/invite')}
          style={styles.headerBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={26} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      {loading && invites.length === 0 ? (
        <View style={styles.centerState}><ActivityIndicator color={Colors.primary} /></View>
      ) : invites.length === 0 ? (
        <View style={styles.centerState}>
          <Text style={styles.emptyText}>No invitations yet</Text>
          <TouchableOpacity
            style={styles.cta}
            onPress={() => router.push('/trainer/invite')}
            activeOpacity={0.85}
          >
            <Text style={styles.ctaText}>Invite an athlete</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {invites.map((inv) => {
            const meta = STATUS_META[inv.status];
            const expired = inv.status === 'pending' && new Date(inv.expires_at).getTime() < Date.now();
            const liveStatus = expired ? 'expired' : inv.status;
            const liveMeta = STATUS_META[liveStatus as TrainerInvite['status']] ?? meta;
            return (
              <View key={inv.id} style={styles.inviteCard}>
                <View style={styles.inviteTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inviteEmail} numberOfLines={1}>{inv.email}</Text>
                    <Text style={styles.inviteMeta}>
                      Sent {new Date(inv.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      {' · '}
                      Expires {new Date(inv.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: liveMeta.color + '22' }]}>
                    <Text style={[styles.statusText, { color: liveMeta.color }]}>{liveMeta.label}</Text>
                  </View>
                </View>

                {inv.status === 'pending' && !expired && (
                  <>
                    <View style={styles.codeBlock}>
                      <Text style={styles.codeText}>{inv.invite_code}</Text>
                    </View>
                    <View style={styles.inviteActions}>
                      <TouchableOpacity onPress={() => handleCopy(inv.invite_code)} style={styles.actionBtn} activeOpacity={0.85}>
                        <Ionicons name="copy-outline" size={14} color={Colors.text} />
                        <Text style={styles.actionText}>Copy</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleShare(inv.invite_code)} style={styles.actionBtn} activeOpacity={0.85}>
                        <Ionicons name="share-outline" size={14} color={Colors.text} />
                        <Text style={styles.actionText}>Share</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleRevoke(inv)}
                        style={[styles.actionBtn, styles.actionBtnDanger]}
                        activeOpacity={0.85}
                        disabled={busyId === inv.id}
                      >
                        <Ionicons name="trash-outline" size={14} color={Colors.error} />
                        <Text style={[styles.actionText, { color: Colors.error }]}>Revoke</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2 },

  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.md },
  emptyText: { color: Colors.textSecondary, fontSize: FontSize.body },
  cta: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm + 4, paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
  },
  ctaText: { color: Colors.black, fontSize: FontSize.body, fontWeight: FontWeight.bold },

  inviteCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xs + 2,
    gap: Spacing.sm,
  },
  inviteTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  inviteEmail: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  inviteMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  statusPill: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: BorderRadius.sm },
  statusText: { fontSize: 10, fontWeight: FontWeight.extrabold, letterSpacing: 1.2, textTransform: 'uppercase' },

  codeBlock: {
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 2,
    alignItems: 'center',
  },
  codeText: {
    color: Colors.primary,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    letterSpacing: 4,
  },

  inviteActions: { flexDirection: 'row', gap: Spacing.xs },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingVertical: 6, paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.sm,
  },
  actionBtnDanger: { backgroundColor: 'rgba(239, 68, 68, 0.12)' },
  actionText: { color: Colors.text, fontSize: FontSize.caption, fontWeight: FontWeight.semibold },
});
