import React from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Image, TouchableOpacity, Linking } from 'react-native';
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
            onPress={() => router.push('/settings-general')}
            style={styles.gearButton}
            activeOpacity={0.85}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="settings-outline" size={20} color={Colors.text} />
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

        {/* Fitness baseline — from onboarding data */}
        {(profile?.row_500m_seconds || profile?.wall_ball_unbroken || profile?.plank_hold_seconds) && (
          <>
            <Text style={styles.sectionTitle}>FITNESS BASELINE</Text>
            <Card>
              {profile?.row_500m_seconds ? (
                <BaselineRow
                  icon="boat-outline"
                  label="500m Row"
                  value={formatTime(profile.row_500m_seconds)}
                />
              ) : null}
              {profile?.wall_ball_unbroken ? (
                <BaselineRow
                  icon="basketball-outline"
                  label="Wall balls unbroken"
                  value={`${profile.wall_ball_unbroken}`}
                />
              ) : null}
              {profile?.plank_hold_seconds ? (
                <BaselineRow
                  icon="time-outline"
                  label="Plank hold"
                  value={formatTime(profile.plank_hold_seconds)}
                  last
                />
              ) : null}
            </Card>
          </>
        )}

        {/* MY TRAINING */}
        <Text style={styles.sectionTitle}>MY TRAINING</Text>
        <Card>
          <MenuRow
            icon="trophy-outline"
            label="Personal Records"
            onPress={() => router.push('/(tabs)/progress')}
          />
          <MenuRow
            icon="calendar-outline"
            label="Plan"
            onPress={() => router.push('/(tabs)/plan')}
          />
          <MenuRow
            icon="people-outline"
            label="Coaches"
            hint="Trainers who can see your progress"
            onPress={() => router.push('/coaches')}
            last
          />
        </Card>

        {/* TRAINER MODE — visible to all users; an entry to the trainer
            dashboard. Empty roster shows an explainer. */}
        <Text style={styles.sectionTitle}>TRAINER MODE</Text>
        <Card>
          <MenuRow
            icon="ribbon-outline"
            label="Trainer dashboard"
            hint="Manage athletes"
            onPress={() => router.push('/trainer')}
            last
          />
        </Card>

        {/* MY PREFERENCES */}
        <Text style={styles.sectionTitle}>MY PREFERENCES</Text>
        <Card>
          <MenuRow
            icon="settings-outline"
            label="General"
            hint="Units"
            onPress={() => router.push('/settings-general')}
          />
          <MenuRow
            icon="fitness-outline"
            label="Workouts"
            hint={`${daysPerWeek} days/wk`}
            onPress={() => router.push('/profile-edit')}
            last
          />
        </Card>

        {/* SUPPORT (live) */}
        <Text style={styles.sectionTitle}>SUPPORT</Text>
        <Card>
          <MenuRow
            icon="chatbubble-ellipses-outline"
            label="Send Feedback"
            onPress={() =>
              Linking.openURL(
                'mailto:hello@arcustraining.app?subject=Arcus%20Feedback'
              ).catch(() => Alert.alert('No email app', 'Set up an email client and try again.'))
            }
          />
          <MenuRow
            icon="information-circle-outline"
            label="About"
            hint="v1.0.0"
            onPress={() => router.push('/about')}
            last
          />
        </Card>

        {/* COMING IN V1.1 — grouped preview of in-pipeline features.
            Visually muted so it reads as intentional roadmap, not
            half-finished work. */}
        <Text style={[styles.sectionTitle, styles.previewSectionTitle]}>COMING IN V1.1</Text>
        <View style={styles.previewWrap}>
          <Card>
            <MenuRow
              icon="apps-outline"
              label="Connected Apps & Devices"
              hint="Apple Health · Strava · Runna"
              onPress={() => notImplemented('Connected Apps & Devices — Apple Health, Strava, Runna coming in v1.1')}
            />
            <MenuRow
              icon="notifications-outline"
              label="Notifications"
              hint="Push reminders"
              onPress={() => notImplemented('Notifications')}
            />
            <MenuRow
              icon="lock-closed-outline"
              label="Privacy controls"
              hint="Granular data sharing"
              onPress={() => notImplemented('Privacy')}
            />
            <MenuRow
              icon="help-circle-outline"
              label="Help Centre"
              hint="FAQ + guides"
              onPress={() => notImplemented('Help Centre')}
              last
            />
          </Card>
        </View>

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

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statTile}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function BaselineRow({
  icon,
  label,
  value,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.menuRow, !last && styles.menuRowBorder]}>
      <View style={styles.menuIconWrap}>
        <Ionicons name={icon} size={18} color={Colors.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      <View style={styles.menuRight}>
        <Text style={styles.baselineValue}>{value}</Text>
      </View>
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
  gearButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surface,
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
  baselineValue: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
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
  previewSectionTitle: {
    color: Colors.primary,
    opacity: 0.7,
  },
  previewWrap: {
    opacity: 0.55,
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
