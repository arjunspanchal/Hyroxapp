import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Button } from '../../src/components/Button';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';
import { useSentInvitations } from '../../src/hooks/useTrainer';

export default function InviteScreen() {
  const { create } = useSentInvitations();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [issuedShareText, setIssuedShareText] = useState<string | null>(null);

  const handleSubmit = async () => {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      Alert.alert('Invalid email', 'Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const r = await create(e);
      setIssuedCode(r.invite.invite_code);
      setIssuedShareText(r.share_text);
    } catch (err: any) {
      const msg = String(err?.message ?? '');
      if (msg.includes('already_active_relationship')) {
        Alert.alert('Already connected', 'You already have an active relationship with this user.');
      } else if (msg.includes('pending_invite_exists')) {
        Alert.alert('Already invited', 'You already have a pending invite to this email. View it in Invitations.');
      } else if (msg.includes('cannot_invite_self')) {
        Alert.alert('Self invite', "You can't invite yourself.");
      } else if (msg.includes('invalid_email')) {
        Alert.alert('Invalid email', 'Enter a valid email address.');
      } else {
        Alert.alert('Could not send invite', msg || 'Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    if (!issuedShareText) return;
    try {
      await Share.share({ message: issuedShareText });
    } catch {
      /* user cancelled */
    }
  };

  const handleCopy = async () => {
    if (!issuedCode) return;
    await Clipboard.setStringAsync(issuedCode);
    Alert.alert('Code copied', `${issuedCode} is in your clipboard.`);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="close" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Invite athlete</Text>
        <View style={styles.headerBtn} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!issuedCode ? (
            <>
              <View style={styles.hero}>
                <View style={styles.heroIcon}>
                  <Ionicons name="person-add" size={28} color={Colors.primary} />
                </View>
                <Text style={styles.heroTitle}>Add an athlete to your roster</Text>
                <Text style={styles.heroSub}>
                  We'll generate a code your athlete can enter in Arcus. They control whether to accept; they can revoke at any time.
                </Text>
              </View>

              <View style={styles.section}>
                <Text style={styles.label}>Athlete's email</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="athlete@example.com"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                />
              </View>

              <View style={styles.helper}>
                <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
                <Text style={styles.helperText}>
                  Invites expire in 14 days. You can revoke any time before they're accepted.
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.hero}>
                <View style={[styles.heroIcon, { backgroundColor: Colors.primaryMuted }]}>
                  <Ionicons name="checkmark-circle" size={36} color={Colors.primary} />
                </View>
                <Text style={styles.heroTitle}>Invite created</Text>
                <Text style={styles.heroSub}>
                  Share this code with your athlete. They open Arcus → Settings → Coaches → "Enter code".
                </Text>
              </View>

              <View style={styles.codeCard}>
                <Text style={styles.codeLabel}>INVITE CODE</Text>
                <Text style={styles.codeValue}>{issuedCode}</Text>
                <View style={styles.codeActions}>
                  <TouchableOpacity onPress={handleCopy} style={styles.codeActionBtn} activeOpacity={0.85}>
                    <Ionicons name="copy-outline" size={16} color={Colors.text} />
                    <Text style={styles.codeActionText}>Copy</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleShare} style={styles.codeActionBtn} activeOpacity={0.85}>
                    <Ionicons name="share-outline" size={16} color={Colors.text} />
                    <Text style={styles.codeActionText}>Share</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {!issuedCode ? (
            <Button
              title="Generate invite"
              onPress={handleSubmit}
              loading={submitting}
              disabled={!email.trim() || submitting}
              size="lg"
              style={{ width: '100%' }}
            />
          ) : (
            <Button
              title="Done"
              onPress={() => router.back()}
              size="lg"
              style={{ width: '100%' }}
            />
          )}
        </View>
      </KeyboardAvoidingView>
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
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2 },

  scroll: { padding: Spacing.md, paddingBottom: Spacing.xxl },
  hero: { alignItems: 'center', paddingVertical: Spacing.lg, gap: Spacing.xs + 2 },
  heroIcon: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: Colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, textAlign: 'center', letterSpacing: -0.2, marginTop: Spacing.xs },
  heroSub: { color: Colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', lineHeight: 20, paddingHorizontal: Spacing.sm },

  section: { marginBottom: Spacing.md },
  label: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: Spacing.xs + 2,
  },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
  },

  helper: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceTint,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'flex-start',
  },
  helperText: { color: Colors.textSecondary, fontSize: FontSize.caption, lineHeight: 18, flex: 1 },

  codeCard: {
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryMuted,
    marginBottom: Spacing.md,
  },
  codeLabel: { color: Colors.primary, fontSize: 10, fontWeight: FontWeight.extrabold, letterSpacing: 2 },
  codeValue: {
    color: Colors.text,
    fontSize: 42,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    letterSpacing: 6,
    marginTop: Spacing.xs,
  },
  codeActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  codeActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
  },
  codeActionText: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },

  footer: {
    padding: Spacing.md,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
