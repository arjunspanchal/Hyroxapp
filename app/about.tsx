import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';

const VERSION = Constants.expoConfig?.version ?? '1.0.0';

// Curated changelog. Newest first. Keep entries short — "What changed"
// not "Why we built it." The user reads this to know what's new since
// last build, not to read marketing copy.
const CHANGELOG: Array<{
  version: string;
  date: string;
  added: string[];
  changed?: string[];
  fixed?: string[];
}> = [
  {
    version: '1.0.0 (beta)',
    date: '2026-06-08',
    added: [
      'PR Library — track running, station, and strength PRs',
      'Auto-detected PRs from workout completions celebrate on summary',
      'Race countdown card on Today with phase-aware copy',
      'Runna mode — opt-in via Settings, swaps run-day UI to a Runna placeholder',
      'Share button on PR celebration (social loop for screenshots)',
      'Sparklines on PR rows when you have 2+ records',
      'Activities tab restructured: Recent activity / Personal Records / Progress charts (coming)',
    ],
    changed: [
      '5K pace target now sourced from your latest 5K PR (not the old profile field)',
      'Workout-summary celebration uses haptic feedback on PRs',
      'Settings: new TRAINING and RUN TRACKING sections',
      'Brand: HYROX → ARCUS on user-facing surfaces',
    ],
    fixed: [
      'Workout-complete endpoint now verifies ownership before marking done',
    ],
  },
];

export default function AboutScreen() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>About</Text>
        <View style={{ width: 32 }} />
      </View>
      <View style={styles.headerDivider} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Hero */}
        <View style={styles.hero}>
          <Text style={styles.brand}>ARCUS</Text>
          <Text style={styles.tagline}>Hyrox training, built around your week.</Text>
          <Text style={styles.version}>Version {VERSION} · Beta</Text>
        </View>

        {/* What's new */}
        <Text style={styles.sectionTitle}>WHAT'S NEW</Text>
        {CHANGELOG.map((entry) => (
          <View key={entry.version} style={styles.entry}>
            <View style={styles.entryHeader}>
              <Text style={styles.entryVersion}>{entry.version}</Text>
              <Text style={styles.entryDate}>{entry.date}</Text>
            </View>
            {entry.added && entry.added.length > 0 && (
              <ChangeBlock label="Added" items={entry.added} accent={Colors.primary} />
            )}
            {entry.changed && entry.changed.length > 0 && (
              <ChangeBlock label="Changed" items={entry.changed} accent={Colors.recoveryYellow} />
            )}
            {entry.fixed && entry.fixed.length > 0 && (
              <ChangeBlock label="Fixed" items={entry.fixed} accent={Colors.success} />
            )}
          </View>
        ))}

        {/* Credits / links */}
        <Text style={styles.sectionTitle}>LINKS</Text>
        <View style={styles.linkCard}>
          <LinkRow
            icon="mail-outline"
            label="Send feedback"
            onPress={() => Linking.openURL('mailto:hello@arcustraining.app?subject=Arcus%20Feedback').catch(() => {})}
          />
          <LinkRow
            icon="document-text-outline"
            label="Privacy policy"
            onPress={() => Linking.openURL('https://arcustraining.app/privacy').catch(() => {})}
          />
          <LinkRow
            icon="reader-outline"
            label="Terms of service"
            onPress={() => Linking.openURL('https://arcustraining.app/terms').catch(() => {})}
            last
          />
        </View>

        <Text style={styles.footer}>
          Built with love for the Hyrox community.{'\n'}Made in India.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function ChangeBlock({
  label,
  items,
  accent,
}: {
  label: string;
  items: string[];
  accent: string;
}) {
  return (
    <View style={styles.changeBlock}>
      <Text style={[styles.changeLabel, { color: accent }]}>{label}</Text>
      {items.map((item, i) => (
        <View key={i} style={styles.changeItem}>
          <View style={[styles.changeBullet, { backgroundColor: accent }]} />
          <Text style={styles.changeText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

function LinkRow({
  icon,
  label,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.linkRow, !last && styles.linkRowBorder]}
    >
      <Ionicons name={icon} size={18} color={Colors.primary} />
      <Text style={styles.linkLabel}>{label}</Text>
      <Ionicons name="open-outline" size={16} color={Colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  backBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.black },
  headerDivider: { height: 1, backgroundColor: Colors.border },
  scroll: { padding: Spacing.lg, paddingBottom: Spacing.xxl },

  hero: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.xs,
  },
  brand: {
    color: Colors.primary,
    fontSize: 36,
    fontWeight: FontWeight.black,
    letterSpacing: 4,
  },
  tagline: {
    color: Colors.text,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: 4,
  },
  version: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: Spacing.sm,
  },

  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },

  entry: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  entryHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  entryVersion: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
  },
  entryDate: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
  },

  changeBlock: {
    marginBottom: Spacing.sm,
  },
  changeLabel: {
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  changeItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: 4,
  },
  changeBullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 7,
  },
  changeText: {
    color: Colors.text,
    fontSize: FontSize.body,
    flex: 1,
    lineHeight: 20,
  },

  linkCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  linkRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  linkLabel: {
    flex: 1,
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },

  footer: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: Spacing.xl,
    opacity: 0.6,
  },
});
