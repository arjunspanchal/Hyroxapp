import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/Button';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';
import { useMyTrainers, useReceivedInvitations } from '../src/hooks/useTrainer';

export default function CoachesScreen() {
  const { trainers, loading: trainersLoading, refresh: refreshTrainers, revoke } = useMyTrainers();
  const { invites: pendingInvites, accept, decline } = useReceivedInvitations();
  const [enterCodeVisible, setEnterCodeVisible] = useState(false);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAccept = async (inviteCode: string) => {
    setBusyId(inviteCode);
    try {
      await accept(inviteCode);
      await refreshTrainers();
      Alert.alert('Accepted', 'Your coach can now see your training progress.');
    } catch (e: any) {
      Alert.alert('Could not accept', e?.message ?? 'Try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (inviteCode: string) => {
    setBusyId(inviteCode);
    try { await decline(inviteCode); } finally { setBusyId(null); }
  };

  const handleEnterCode = async () => {
    const c = code.trim().toUpperCase();
    if (c.length !== 8) {
      Alert.alert('Invalid code', 'The code is 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const r = await accept(c);
      if (r.kind === 'already_active') {
        Alert.alert('Already connected', 'This trainer is already in your roster.');
      } else {
        Alert.alert('Coach added', 'They can now see your training progress.');
      }
      await refreshTrainers();
      setEnterCodeVisible(false);
      setCode('');
    } catch (e: any) {
      const msg = String(e?.message ?? '');
      if (msg.includes('invite_not_found')) Alert.alert('Code not found', 'Double-check the code.');
      else if (msg.includes('invite_expired')) Alert.alert('Expired', 'This code expired. Ask for a new one.');
      else if (msg.includes('email_mismatch')) Alert.alert('Wrong email', 'This invite was sent to a different email address.');
      else if (msg.includes('invite_not_pending')) Alert.alert('Already used', 'This code has already been used or revoked.');
      else if (msg.includes('cannot_accept_self_invite')) Alert.alert('Your own invite', "You can't accept an invite you created.");
      else Alert.alert('Could not accept', msg || 'Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = (relationshipId: string, name: string | null) => {
    Alert.alert(
      'Remove coach?',
      `${name ?? 'Your coach'} will lose access to your training data immediately.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try { await revoke(relationshipId); }
            catch (e: any) { Alert.alert('Could not remove', e?.message ?? 'Try again.'); }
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
        <Text style={styles.headerTitle}>Coaches</Text>
        <TouchableOpacity
          onPress={() => setEnterCodeVisible(true)}
          style={styles.headerBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
        >
          <Ionicons name="key-outline" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Pending invites — surfaced first */}
        {pendingInvites.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>PENDING INVITATIONS</Text>
            {pendingInvites.map((inv) => (
              <View key={inv.id} style={styles.inviteCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inviteName}>
                    {inv.trainer_name ?? 'A trainer'}
                  </Text>
                  <Text style={styles.inviteMeta}>
                    Wants to add you to their athlete roster
                  </Text>
                  <Text style={styles.inviteCode}>Code: {inv.invite_code}</Text>
                </View>
                <View style={styles.inviteActions}>
                  <TouchableOpacity
                    onPress={() => handleDecline(inv.invite_code)}
                    style={[styles.inviteAction, styles.declineBtn]}
                    activeOpacity={0.85}
                    disabled={busyId === inv.invite_code}
                  >
                    <Text style={styles.declineText}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleAccept(inv.invite_code)}
                    style={[styles.inviteAction, styles.acceptBtn]}
                    activeOpacity={0.85}
                    disabled={busyId === inv.invite_code}
                  >
                    <Text style={styles.acceptText}>Accept</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </>
        )}

        <Text style={styles.sectionLabel}>YOUR COACHES</Text>
        {trainersLoading && trainers.length === 0 ? (
          <View style={{ alignItems: 'center', padding: Spacing.md }}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : trainers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="people-outline" size={32} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No coaches yet</Text>
            <Text style={styles.emptyText}>
              If a trainer or gym coach gave you a code, tap the key icon in the top right to add them.
            </Text>
            <TouchableOpacity
              style={styles.emptyCta}
              onPress={() => setEnterCodeVisible(true)}
              activeOpacity={0.85}
            >
              <Ionicons name="key-outline" size={16} color={Colors.primary} />
              <Text style={styles.emptyCtaText}>Enter invite code</Text>
            </TouchableOpacity>
          </View>
        ) : (
          trainers.map((t) => (
            <View key={t.relationship_id} style={styles.coachCard}>
              <View style={styles.coachAvatar}>
                <Text style={styles.coachAvatarLetter}>
                  {(t.full_name || 'C').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.coachName}>{t.full_name ?? 'Unnamed coach'}</Text>
                <Text style={styles.coachSince}>
                  Coaching since {new Date(t.accepted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => handleRevoke(t.relationship_id, t.full_name)}
                style={styles.revokeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
          ))
        )}

        {/* Privacy explanation */}
        <View style={styles.privacyCard}>
          <Ionicons name="lock-closed-outline" size={16} color={Colors.textSecondary} />
          <Text style={styles.privacyText}>
            Coaches get read-only access to your plan progress, PRs, race countdowns, and recent workouts. They can't message you, modify your plan, or see anything else. You can remove a coach any time — access is cut immediately.
          </Text>
        </View>
      </ScrollView>

      {/* Enter code modal */}
      <Modal
        visible={enterCodeVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEnterCodeVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Enter invite code</Text>
              <TouchableOpacity onPress={() => { setEnterCodeVisible(false); setCode(''); }} hitSlop={12}>
                <Ionicons name="close" size={22} color={Colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Your coach gave you an 8-character code. Enter it below.
            </Text>
            <TextInput
              style={styles.codeInput}
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase())}
              placeholder="XXXXXXXX"
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={8}
              autoFocus
            />
            <Button
              title="Accept invite"
              onPress={handleEnterCode}
              loading={submitting}
              disabled={code.length !== 8 || submitting}
              size="lg"
              style={{ width: '100%' }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  headerTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2 },

  scroll: { padding: Spacing.md, paddingBottom: Spacing.xl },
  sectionLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },

  inviteCard: {
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xs + 2,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
    gap: Spacing.sm,
  },
  inviteName: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  inviteMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  inviteCode: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: FontWeight.bold, marginTop: 4, letterSpacing: 1 },
  inviteActions: { flexDirection: 'row', gap: Spacing.xs + 2, marginTop: Spacing.xs },
  inviteAction: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  acceptBtn: { backgroundColor: Colors.primary },
  acceptText: { color: Colors.black, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  declineBtn: { backgroundColor: Colors.surfaceLight },
  declineText: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },

  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyTitle: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold, marginTop: Spacing.xs },
  emptyText: { color: Colors.textSecondary, fontSize: FontSize.caption, textAlign: 'center', lineHeight: 18 },
  emptyCta: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md,
    backgroundColor: Colors.primaryMuted,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.sm,
  },
  emptyCtaText: { color: Colors.primary, fontSize: FontSize.body, fontWeight: FontWeight.bold },

  coachCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xs + 2,
  },
  coachAvatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  coachAvatarLetter: { color: Colors.primary, fontSize: FontSize.body, fontWeight: FontWeight.black },
  coachName: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.bold },
  coachSince: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  revokeBtn: { padding: 4 },

  privacyCard: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.lg,
    alignItems: 'flex-start',
  },
  privacyText: { color: Colors.textSecondary, fontSize: FontSize.caption, lineHeight: 18, flex: 1 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2 },
  modalSub: { color: Colors.textSecondary, fontSize: FontSize.body, lineHeight: 20 },
  codeInput: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    color: Colors.primary,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    letterSpacing: 6,
  },
});
