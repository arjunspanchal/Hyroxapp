import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';

interface Props {
  category: 'running' | 'station' | 'strength';
  recordCount: number;
  totalDefinitions: number;
  /** "5 km Run · 21:00" — shown when a current record exists in this category. */
  bestRecentLabel?: string | null;
  onPress: () => void;
}

const CATEGORY_META: Record<
  Props['category'],
  { label: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  running:  { label: 'Running',  icon: 'walk-outline' },
  station:  { label: 'Station',  icon: 'fitness-outline' },
  strength: { label: 'Strength', icon: 'barbell-outline' },
};

export function PRCategoryCard({
  category,
  recordCount,
  totalDefinitions,
  bestRecentLabel,
  onPress,
}: Props) {
  const meta = CATEGORY_META[category];
  const isEmpty = recordCount === 0;

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={styles.card}>
      <View style={styles.iconWrap}>
        <Ionicons name={meta.icon} size={20} color={Colors.primary} />
      </View>
      <View style={styles.body}>
        <Text style={styles.label}>{meta.label}</Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {isEmpty
            ? `${totalDefinitions} PRs available · tap to log your first`
            : bestRecentLabel
              ? `${recordCount} of ${totalDefinitions} · ${bestRecentLabel}`
              : `${recordCount} of ${totalDefinitions} tracked`}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.xs + 2,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm + 2,
  },
  body: { flex: 1 },
  label: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.2,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
  },
});
