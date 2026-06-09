import React from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Image, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { useProfile } from '../../src/hooks/useProfile';
import { Card } from '../../src/components/Card';
import { Colors, Spacing, FontSize, FontWeight } from '../../src/lib/constants';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { profile } = useProfile();

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/');
        },
      },
    ]);
  };

  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Athlete';
  const firstInitial = (displayName || 'A').charAt(0).toUpperCase();
  const avatarUrl = profile?.avatar_url;
  const daysPerWeek = profile?.days_per_week || 4;
  const fiveKSeconds = profile?.most_recent_5km_pr_seconds;
  const raceDate = profile?.race_date;

  const joinedDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : null;

  // Tier computation — placeholder scoring so the UI feels alive
  // Later this wires to server `points` / workout streak
  const tier = computeTier(daysPerWeek);

  const notImplemented = (feature: string) =>
    Alert.alert(feature, 'Coming soon.');

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <View style={{ width: 40 }} />
          <Text style={styles.topBrand}>ARCUS</Text>
          <TouchableOpacity
            onPress={() => notImplemented('Rewards')}
            style={styles.giftButton}
            activeOpacity={0.85}
          >
            <Ionicons name="gift-outline" size={20} color={Colors.background} />
          </TouchableOpacity>
        </View>

        {/* Avatar block — centered */}
        <View style={styles.heroBlock}>
          <View style={styles.avatarRing}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{firstInitial}</Text>
              </View>
            )}
            <View style={styles.tierCrown}>
              <Ionicons name="trophy" size={12} color={Colors.background} />
            </View>
          </View>
          <Text style={styles.name}>{displayName}</Text>
          {joinedDate && <Text style={styles.joined}>Joined {joinedDate}</Text>}

          <TouchableOpacity
            style={styles.editPill}
            onPress={() => router.push('/profile-edit')}
            activeOpacity={0.85}
          >
            <Text style={styles.editPillText}>EDIT PROFILE</Text>
          </TouchableOpacity>
        </View>

        {/* Tier card */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => notImplemented('Tier Rewards')}
          style={styles.tierCard}
        >
          <View style={styles.tierBadge}>
            <Ionicons name="shield" size={36} color={Colors.background} />
            <Text style={styles.tierBadgeLetter}>H</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tierName}>{tier.name}</Text>
            <View style={styles.tierBarTrack}>
              <View style={[styles.tierBarFill, { width: `${tier.progress * 100}%` }]} />
            </View>
            <Text style={styles.tierHint}>
              {tier.nextName
                ? `${tier.pointsToNext.toLocaleString()}pts to ${tier.nextName}`
                : 'Top tier reached'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={Colors.textMuted} />
        </TouchableOpacity>

        {/* Quick stats */}
        <View style={styles.statsRow}>
          <StatTile label="DAYS / WK" value={`${daysPerWeek}`} />
          <StatTile
            label="5K"
            value={fiveKSeconds ? formatTime(fiveKSeconds) : '—'}
          />
          <StatTile
            label="RACE"
            value={raceDate ? formatShortDate(raceDate) : '—'}
          />
        </View>

        {/* MY STUFF */}
        <Text style={styles.sectionTitle}>MY STUFF</Text>
        <Card>
          <MenuRow
            icon="apps-outline"
            label="Connected Apps & Devices"
            hint="Coming soon"
            onPress={() => notImplemented('Connected Apps & Devices — Apple Health, Strava, Runna coming in v1.1')}
          />
          <MenuRow
            icon="trophy-outline"
            label="Personal Bests"
            onPress={() => router.push('/(tabs)/progress')}
          />
          <MenuRow
            icon="pricetag-outline"
            label="Offers"
            onPress={() => notImplemented('Offers')}
          />
          <MenuRow
            icon="qr-code-outline"
            label="Codes"
            onPress={() => notImplemented('Codes')}
          />
          <MenuRow
            icon="ribbon-outline"
            label="Subscription"
            hint={tier.name}
            onPress={() => notImplemented('Subscription')}
            last
          />
        </Card>

        {/* MY PREFERENCES */}
        <Text style={styles.sectionTitle}>MY PREFERENCES</Text>
        <Card>
          <MenuRow
            icon="settings-outline"
            label="General"
            hint="Units, theme, language"
            onPress={() => router.push('/settings-general')}
          />
          <MenuRow
            icon="fitness-outline"
            label="Workouts"
            hint={`${daysPerWeek} days/wk`}
            onPress={() => router.push('/profile-edit')}
          />
          <MenuRow
            icon="notifications-outline"
            label="Notifications"
            hint="On"
            onPress={() => notImplemented('Notifications')}
          />
          <MenuRow
            icon="lock-closed-outline"
            label="Privacy"
            onPress={() => notImplemented('Privacy')}
            last
          />
        </Card>

        {/* SUPPORT */}
        <Text style={styles.sectionTitle}>SUPPORT</Text>
        <Card>
          <MenuRow
            icon="help-circle-outline"
            label="Help Centre"
            onPress={() => notImplemented('Help Centre')}
          />
          <MenuRow
            icon="chatbubble-ellipses-outline"
            label="Send Feedback"
            onPress={() => notImplemented('Feedback')}
          />
          <MenuRow
            icon="information-circle-outline"
            label="About"
            hint="v1.0.0"
            onPress={() => router.push('/about')}
            last
          />
        </Card>

        {/* Sign out */}
        <TouchableOpacity
          style={styles.signOutButton}
          onPress={handleSignOut}
          activeOpacity={0.85}
        >
          <Ionicons name="log-out-outline" size={18} color={Colors.error} />
          <Text style={styles.signOutText}>SIGN OUT</Text>
        </TouchableOpacity>

        <Text style={styles.footerBrand}>ARCUS</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── helpers ─────────────────────────────────────────────────────────────────

interface TierInfo {
  name: string;
  nextName: string | null;
  points: number;
  pointsToNext: number;
  progress: number; // 0..1 within current tier
}

function computeTier(daysPerWeek: number): TierInfo {
  // Placeholder scoring — replace with server-computed points later.
  // 100pts per week trained + some fluff so the bar isn't empty.
  const days = Number(daysPerWeek || 4);
  const weeks = 8; // until we have real workout counts
  const points = days * weeks * 25;

  const tiers = [
    { name: 'Bronze', threshold: 0 },
    { name: 'Silver', threshold: 1000 },
    { name: 'Gold', threshold: 2500 },
    { name: 'Platinum', threshold: 5000 },
    { name: 'Elite', threshold: 10000 },
  ];

  let current = tiers[0];
  let next: typeof tiers[number] | null = tiers[1] ?? null;
  for (let i = 0; i < tiers.length; i++) {
    if (points >= tiers[i].threshold) {
      current = tiers[i];
      next = tiers[i + 1] ?? null;
    }
  }

  const pointsToNext = next ? next.threshold - points : 0;
  const progress = next
    ? (points - current.threshold) / (next.threshold - current.threshold)
    : 1;

  return {
    name: current.name,
    nextName: next?.name ?? null,
    points,
    pointsToNext: Math.max(0, pointsToNext),
    progress: Math.max(0.02, Math.min(1, progress)),
  };
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statTile}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function MenuRow({
  icon,
  label,
  hint,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.menuRow, !last && styles.menuRowBorder]}
    >
      <View style={styles.menuIconWrap}>
        <Ionicons name={icon} size={18} color={Colors.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      <View style={styles.menuRight}>
        {hint ? <Text style={styles.menuHint}>{hint}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatShortDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
  } catch {
    return dateStr;
  }
}

// ── styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.lg, paddingBottom: Spacing.xxl },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  topBrand: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.black,
    letterSpacing: 4,
  },
  giftButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Hero block
  heroBlock: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  avatarRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  avatarImage: { width: 108, height: 108, borderRadius: 54 },
  avatar: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: Colors.primary,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
  },
  tierCrown: {
    position: 'absolute',
    bottom: 6,
    right: 2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  name: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
  },
  joined: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
  },
  editPill: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.xl,
    backgroundColor: Colors.text,
    borderRadius: 999,
  },
  editPillText: {
    color: Colors.background,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.black,
    letterSpacing: 2,
  },

  // Tier card
  tierCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary,
    marginBottom: Spacing.md,
  },
  tierBadge: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierBadgeLetter: {
    position: 'absolute',
    color: Colors.background,
    fontSize: 16,
    fontWeight: FontWeight.black,
  },
  tierName: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
  },
  tierBarTrack: {
    height: 6,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 3,
    marginTop: Spacing.xs + 2,
    overflow: 'hidden',
  },
  tierBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },
  tierHint: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: Spacing.xs + 2,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  statTile: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  statValue: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
  },
  statLabel: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    marginTop: 2,
  },

  // Sections
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },

  // Menu rows
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuIconWrap: {
    width: 28,
    alignItems: 'center',
  },
  menuLabel: {
    flex: 1,
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  menuHint: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
  },

  // Sign out
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xl,
    paddingVertical: Spacing.md,
    borderWidth: 2,
    borderColor: Colors.error,
    borderRadius: 8,
  },
  signOutText: {
    color: Colors.error,
    fontSize: FontSize.body,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
  },
  footerBrand: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.black,
    letterSpacing: 4,
    textAlign: 'center',
    marginTop: Spacing.xl,
    opacity: 0.4,
  },
});
