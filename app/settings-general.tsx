import React from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../src/components/Card';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';
import { useUnits } from '../src/hooks/useUnits';
import type { UnitsPreference } from '../src/lib/units';

export default function SettingsGeneralScreen() {
  const { units, setUnits } = useUnits();
  const notImplemented = (feature: string) =>
    Alert.alert(feature, 'Coming soon.');

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>General</Text>
        <View style={{ width: 32 }} />
      </View>
      <View style={styles.headerDivider} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* PERSONALIZATION */}
        <Text style={styles.sectionTitle}>PERSONALIZATION</Text>
        <Card>
          <UnitsRow value={units} onChange={setUnits} />
          <Row
            icon="globe-outline"
            label="Language"
            hint="English"
            onPress={() => notImplemented('Language')}
          />
          <Row
            icon="contrast-outline"
            label="Theme"
            hint="Dark"
            onPress={() => notImplemented('Theme')}
          />
          <Row
            icon="pulse-outline"
            label="Haptics"
            hint="On"
            onPress={() => notImplemented('Haptics')}
          />
          <Row
            icon="brush-outline"
            label="App Icon"
            onPress={() => notImplemented('App Icon')}
          />
          <Row
            icon="heart-outline"
            label="Heart rate zones"
            onPress={() => notImplemented('Heart rate zones')}
            last
          />
        </Card>

        {/* ADMIN */}
        <Text style={styles.sectionTitle}>ADMIN</Text>
        <Card>
          <Row
            icon="notifications-outline"
            label="Notifications"
            hint="On"
            onPress={() => notImplemented('Notifications')}
          />
          <Row
            icon="document-text-outline"
            label="Privacy"
            onPress={() => notImplemented('Privacy')}
            last
          />
        </Card>

        {/* Profile shortcut */}
        <Text style={styles.sectionTitle}>PROFILE</Text>
        <Card>
          <Row
            icon="person-outline"
            label="Edit Personal Info"
            hint="Name, DOB, gender"
            onPress={() => router.push('/profile-edit')}
            last
          />
        </Card>

        <Text style={styles.footerBrand}>HYROX</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function UnitsRow({
  value,
  onChange,
}: {
  value: UnitsPreference;
  onChange: (next: UnitsPreference) => void;
}) {
  return (
    <View style={[styles.row, styles.rowBorder]}>
      <View style={styles.iconWrap}>
        <Ionicons name="speedometer-outline" size={20} color={Colors.primary} />
      </View>
      <Text style={styles.rowLabel}>Units</Text>
      <View style={styles.segmented}>
        <SegmentButton
          label="Metric"
          active={value === 'metric'}
          onPress={() => onChange('metric')}
        />
        <SegmentButton
          label="Imperial"
          active={value === 'imperial'}
          onPress={() => onChange('imperial')}
        />
      </View>
    </View>
  );
}

function SegmentButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
    >
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Row({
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
      style={[styles.row, !last && styles.rowBorder]}
    >
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={20} color={Colors.primary} />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowRight}>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </View>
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
  backButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.black,
  },
  headerDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },

  scroll: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },

  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  iconWrap: {
    width: 28,
    alignItems: 'center',
  },
  rowLabel: {
    flex: 1,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.semibold,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  rowHint: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
  },

  segmented: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.full,
    padding: 2,
  },
  segmentBtn: {
    paddingVertical: 6,
    paddingHorizontal: Spacing.md - 2,
    borderRadius: BorderRadius.full,
  },
  segmentBtnActive: {
    backgroundColor: Colors.primary,
  },
  segmentText: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
  },
  segmentTextActive: {
    color: Colors.black,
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
