import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  TouchableOpacity,
  Switch,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../src/components/Card';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';
import { useUnits } from '../src/hooks/useUnits';
import { useUserPreferences } from '../src/hooks/useUserPreferences';
import { useProfile } from '../src/hooks/useProfile';
import type { UnitsPreference } from '../src/lib/units';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_FULL = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const TRACKER_OPTIONS: Array<{ key: 'runna' | 'strava' | 'garmin' | 'other'; label: string }> = [
  { key: 'runna', label: 'Runna' },
  { key: 'strava', label: 'Strava' },
  { key: 'garmin', label: 'Garmin' },
  { key: 'other', label: 'Another app' },
];

export default function SettingsGeneralScreen() {
  const { units, setUnits } = useUnits();
  const { prefs, update: updatePrefs } = useUserPreferences();
  const { profile } = useProfile();
  const [trackerPickerVisible, setTrackerPickerVisible] = useState(false);

  const notImplemented = (feature: string) =>
    Alert.alert(feature, 'Coming soon.');

  const handleRunnaToggle = async (next: boolean) => {
    try {
      await updatePrefs({
        uses_runna: next,
        external_run_tracker: next ? prefs.external_run_tracker ?? 'runna' : null,
      });
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Try again.');
    }
  };

  const handleTrackerSelect = async (key: 'runna' | 'strava' | 'garmin' | 'other') => {
    setTrackerPickerVisible(false);
    try {
      await updatePrefs({ external_run_tracker: key, uses_runna: true });
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Try again.');
    }
  };

  const trainingDays = profile?.training_day_indices ?? [];
  const daysPerWeek = profile?.days_per_week ?? null;
  const trackerLabel =
    TRACKER_OPTIONS.find((o) => o.key === prefs.external_run_tracker)?.label ?? 'Runna';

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
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={{ width: 32 }} />
      </View>
      <View style={styles.headerDivider} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* TRAINING */}
        <Text style={styles.sectionTitle}>TRAINING</Text>
        <Card>
          {/* Schedule preview row */}
          <View style={[styles.row, styles.rowBorder]}>
            <View style={styles.iconWrap}>
              <Ionicons name="calendar-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Training days</Text>
              <View style={styles.dayPills}>
                {DAY_LABELS.map((letter, i) => {
                  const dayIdx = i + 1;
                  const active = trainingDays.includes(dayIdx);
                  return (
                    <View
                      key={i}
                      style={[styles.dayPill, active && styles.dayPillActive]}
                    >
                      <Text style={[styles.dayPillText, active && styles.dayPillTextActive]}>
                        {letter}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
            <TouchableOpacity onPress={() => router.push('/profile-edit')} hitSlop={8}>
              <Ionicons name="pencil-outline" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {daysPerWeek !== null && (
            <Row
              icon="repeat-outline"
              label="Sessions / week"
              hint={`${daysPerWeek}`}
              onPress={() => router.push('/profile-edit')}
            />
          )}
          <Row
            icon="trophy-outline"
            label="Races"
            hint={profile?.race_date ?? 'Set race date'}
            onPress={() => router.push('/races')}
          />
          <Row
            icon="people-outline"
            label="Coaches"
            hint="Trainers with access"
            onPress={() => router.push('/coaches')}
            last
          />
        </Card>

        {/* RUN TRACKING */}
        <Text style={styles.sectionTitle}>RUN TRACKING</Text>
        <Card>
          <View style={[styles.row, styles.rowBorder]}>
            <View style={styles.iconWrap}>
              <Ionicons name="walk-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Use Runna for runs</Text>
              <Text style={styles.rowSub}>
                Skip in-app run logging — track in {trackerLabel}, mark done here.
              </Text>
            </View>
            <Switch
              value={!!prefs.uses_runna}
              onValueChange={handleRunnaToggle}
              trackColor={{ false: Colors.surfaceLight, true: Colors.primaryDark }}
              thumbColor={prefs.uses_runna ? Colors.primary : Colors.textMuted}
            />
          </View>
          {prefs.uses_runna && (
            <Row
              icon="apps-outline"
              label="Run app"
              hint={trackerLabel}
              onPress={() => setTrackerPickerVisible(true)}
              last
            />
          )}
        </Card>

        {/* PERSONALIZATION (live only) */}
        <Text style={styles.sectionTitle}>PERSONALIZATION</Text>
        <Card>
          <UnitsRow value={units} onChange={setUnits} />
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

        {/* COMING IN V1.1 — grouped preview of features in the pipeline.
            Visually muted, clearly labeled. All tap → polite "Coming
            soon" alert. */}
        <Text style={[styles.sectionTitle, styles.previewSectionTitle]}>COMING IN V1.1</Text>
        <View style={styles.previewWrap}>
          <Card>
            <Row
              icon="globe-outline"
              label="Language"
              hint="English only for now"
              onPress={() => notImplemented('Language')}
            />
            <Row
              icon="contrast-outline"
              label="Theme"
              hint="Dark only for now"
              onPress={() => notImplemented('Theme')}
            />
            <Row
              icon="pulse-outline"
              label="Haptics"
              hint="On by default"
              onPress={() => notImplemented('Haptics')}
            />
            <Row
              icon="heart-outline"
              label="Heart rate zones"
              hint="Wearable integration"
              onPress={() => notImplemented('Heart rate zones')}
            />
            <Row
              icon="notifications-outline"
              label="Notifications"
              hint="Push reminders"
              onPress={() => notImplemented('Notifications')}
            />
            <Row
              icon="document-text-outline"
              label="Privacy"
              hint="Granular data controls"
              onPress={() => notImplemented('Privacy')}
              last
            />
          </Card>
        </View>

        <Text style={styles.footerBrand}>ARCUS</Text>
      </ScrollView>

      {/* Tracker picker modal */}
      <Modal
        visible={trackerPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTrackerPickerVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setTrackerPickerVisible(false)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Which app?</Text>
            {TRACKER_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={styles.modalOption}
                onPress={() => handleTrackerSelect(opt.key)}
                activeOpacity={0.85}
              >
                <Text style={[
                  styles.modalOptionText,
                  prefs.external_run_tracker === opt.key && styles.modalOptionTextActive,
                ]}>
                  {opt.label}
                </Text>
                {prefs.external_run_tracker === opt.key && (
                  <Ionicons name="checkmark" size={20} color={Colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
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
  rowSub: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
    lineHeight: 16,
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

  dayPills: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  dayPill: {
    width: 22,
    height: 22,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPillActive: {
    backgroundColor: Colors.primary,
  },
  dayPillText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: FontWeight.bold,
  },
  dayPillTextActive: {
    color: Colors.black,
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

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  modalTitle: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  modalOptionText: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
  },
  modalOptionTextActive: {
    color: Colors.primary,
    fontWeight: FontWeight.bold,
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
