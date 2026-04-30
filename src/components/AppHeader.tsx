import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useProfile } from '../hooks/useProfile';
import { useAuth } from '../context/AuthContext';
import { Color, Space, Type, Radius } from '../lib/theme';

interface Props {
  /** Optional center label (e.g. "Your Plan" / "Activities"). Omit on Today. */
  title?: string;
  /** Shows a small spinner between the title and the calendar icon. */
  busy?: boolean;
  /** Show a bell icon between avatar and title (decorative, no-op for now). */
  showBell?: boolean;
}

/**
 * Global top header shared across all tabs.
 *   [avatar] [bell?]    <title>    [spinner?] [calendar]
 *
 * - Tapping the avatar opens Profile
 * - Tapping the calendar icon opens Training Calendar
 * - The bell is decorative placeholder for future notifications
 */
export function AppHeader({ title, busy = false, showBell = false }: Props) {
  const { profile } = useProfile();
  const { user } = useAuth();

  const avatarInitial = (profile?.full_name || user?.email || 'A')
    .charAt(0)
    .toUpperCase();

  return (
    <View style={styles.topBar}>
      <View style={styles.leftCluster}>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/profile')}
          activeOpacity={0.8}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.avatarBtn}
        >
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImg} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitial}>{avatarInitial}</Text>
            </View>
          )}
        </TouchableOpacity>

        {showBell && (
          <TouchableOpacity
            style={styles.bellBtn}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="notifications-outline" size={20} color={Color.fgPrimary} />
          </TouchableOpacity>
        )}
      </View>

      {title ? <Text style={styles.title}>{title}</Text> : <View />}

      <View style={styles.rightCluster}>
        {busy && (
          <ActivityIndicator
            size="small"
            color={Color.accent}
            style={{ marginRight: Space[2] }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space[4],
    paddingTop: Space[2],
    paddingBottom: Space[2],
    minHeight: 52,
  },
  leftCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space[3],
    minWidth: 80,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 80,
    justifyContent: 'flex-end',
  },
  title: {
    ...Type.h4,
    color: Color.fgPrimary,
    flex: 1,
    textAlign: 'center',
  },

  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: Color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 36, height: 36, borderRadius: Radius.pill },
  avatarFallback: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: Color.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    ...Type.bodyMd,
    color: Color.fgPrimary,
  },

  bellBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Color.surface,
  },

  calendarIconBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Color.surface,
  },
});
