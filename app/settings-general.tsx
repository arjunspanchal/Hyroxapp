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
  Linking,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Card } from '../src/components/Card';
import { Button } from '../src/components/Button';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';
import { useUnits } from '../src/hooks/useUnits';
import { useUserPreferences } from '../src/hooks/useUserPreferences';
import { useProfile } from '../src/hooks/useProfile';
import { useStrava } from '../src/hooks/useStrava';
import { STRAVA_ENABLED } from '../src/lib/features';
import type { UnitsPreference } from '../src/lib/units';
import {
  ensureNotificationPermission,
  scheduleDailyReminder,
  cancelDailyReminder,
} from '../src/lib/notifications';

const PRIVACY_URL = 'https://arcustraining.app/privacy';

type ThemeMode = 'dark' | 'light' | 'system';
const THEME_OPTIONS: Array<{ key: ThemeMode; label: string; hint?: string }> = [
  { key: 'dark', label: 'Dark', hint: 'Default' },
  { key: 'system', label: 'Match system', hint: 'Follow iOS / Android' },
  { key: 'light', label: 'Light', hint: 'Preview — limited screens' },
];

function formatTime(hour: number, minute: number): string {
  const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `${h12}:${minute.toString().padStart(2, '0')} ${ampm}`;
}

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
  const strava = useStrava(STRAVA_ENABLED);
  const [trackerPickerVisible, setTrackerPickerVisible] = useState(false);
  const [themePickerVisible, setThemePickerVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);

  const notImplemented = (feature: string) =>
    Alert.alert(feature, 'Coming soon.');

  // ── Live preference values + defaults ─────────────────────────────────
  const hapticsOn = prefs.haptics_enabled !== false;
  const notifyOn = !!prefs.notifications_enabled;
  const notifyHour = prefs.notification_hour ?? 7;
  const notifyMinute = prefs.notification_minute ?? 0;
  const themeMode = prefs.theme_mode ?? 'dark';
  const themeLabel = THEME_OPTIONS.find((o) => o.key === themeMode)?.label ?? 'Dark';

  // ── Handlers ─────────────────────────────────────────────────────────

  const handleHapticsToggle = async (next: boolean) => {
    try {
      await updatePrefs({ haptics_enabled: next });
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Try again.');
    }
  };

  const handleThemeSelect = async (mode: ThemeMode) => {
    setThemePickerVisible(false);
    try {
      await updatePrefs({ theme_mode: mode });
      if (mode === 'light') {
        Alert.alert(
          'Light mode preview',
          'Saved. Light mode currently affects the status bar only — full screen-by-screen light styling lands in v1.1. Your preference is remembered.'
        );
      }
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Try again.');
    }
  };

  const handleNotificationsToggle = async (next: boolean) => {
    if (next) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Notifications blocked',
          'Enable notifications for Arcus in your phone Settings to receive workout reminders.'
        );
        return;
      }
      try {
        await scheduleDailyReminder(notifyHour, notifyMinute);
        await updatePrefs({ notifications_enabled: true });
      } catch (e: any) {
        Alert.alert('Could not schedule', e?.message ?? 'Try again.');
      }
    } else {
      try {
        await cancelDailyReminder();
        await updatePrefs({ notifications_enabled: false });
      } catch (e: any) {
        Alert.alert('Could not cancel', e?.message ?? 'Try again.');
      }
    }
  };

  const handleTimeChange = async (_e: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setTimePickerVisible(false);
    if (!selected) return;
    const h = selected.getHours();
    const m = selected.getMinutes();
    try {
      await updatePrefs({ notification_hour: h, notification_minute: m });
      if (notifyOn) {
        await scheduleDailyReminder(h, m);
      }
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Try again.');
    }
  };

  const handlePrivacy = async () => {
    try {
      await Linking.openURL(PRIVACY_URL);
    } catch {
      Alert.alert('Could not open', PRIVACY_URL);
    }
  };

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

        {/* CONNECTIONS */}
        {STRAVA_ENABLED && (
        <>
        <Text style={styles.sectionTitle}>CONNECTIONS</Text>
        <Card>
          <View style={styles.row}>
            <View style={styles.iconWrap}>
              <Ionicons name="fitness-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Strava</Text>
              <Text style={styles.rowSub}>
                {strava.status.connected
                  ? `Connected${
                      strava.status.athlete?.firstname ? ` · ${strava.status.athlete.firstname}` : ''
                    } — runs sync in, sessions post out.`
                  : 'Import your runs and post Hyrox sessions to your feed.'}
              </Text>
            </View>
            {strava.loading ? (
              <ActivityIndicator color={Colors.primary} />
            ) : (
              <TouchableOpacity
                onPress={strava.status.connected ? strava.disconnect : strava.connect}
                disabled={strava.busy}
                hitSlop={10}
              >
                <Text
                  style={[
                    styles.stravaAction,
                    strava.status.connected && styles.stravaActionDisconnect,
                  ]}
                >
                  {strava.busy ? '…' : strava.status.connected ? 'Disconnect' : 'Connect'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
          {!!strava.error && <Text style={styles.stravaError}>{strava.error}</Text>}
        </Card>
        </>
        )}

        {/* PERSONALIZATION */}
        <Text style={styles.sectionTitle}>PERSONALIZATION</Text>
        <Card>
          <UnitsRow value={units} onChange={setUnits} />
          <Row
            icon="contrast-outline"
            label="Theme"
            hint={themeLabel}
            onPress={() => setThemePickerVisible(true)}
          />
          <View style={[styles.row, styles.rowBorder]}>
            <View style={styles.iconWrap}>
              <Ionicons name="pulse-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Haptics</Text>
              <Text style={styles.rowSub}>Subtle taps for PRs, workout completion.</Text>
            </View>
            <Switch
              value={hapticsOn}
              onValueChange={handleHapticsToggle}
              trackColor={{ false: Colors.surfaceLight, true: Colors.primaryDark }}
              thumbColor={hapticsOn ? Colors.primary : Colors.textMuted}
            />
          </View>
          <Row
            icon="document-text-outline"
            label="Privacy policy"
            hint="arcustraining.app/privacy"
            onPress={handlePrivacy}
            last
          />
        </Card>

        {/* NOTIFICATIONS — local-only daily reminder. No APNS / Apple Dev required. */}
        <Text style={styles.sectionTitle}>NOTIFICATIONS</Text>
        <Card>
          <View style={[styles.row, notifyOn && styles.rowBorder]}>
            <View style={styles.iconWrap}>
              <Ionicons name="notifications-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Daily workout reminder</Text>
              <Text style={styles.rowSub}>On-device reminder. No login or push setup needed.</Text>
            </View>
            <Switch
              value={notifyOn}
              onValueChange={handleNotificationsToggle}
              trackColor={{ false: Colors.surfaceLight, true: Colors.primaryDark }}
              thumbColor={notifyOn ? Colors.primary : Colors.textMuted}
            />
          </View>
          {notifyOn && (
            <Row
              icon="time-outline"
              label="Reminder time"
              hint={formatTime(notifyHour, notifyMinute)}
              onPress={() => setTimePickerVisible(true)}
              last
            />
          )}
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

        {/* COMING IN V1.1 — items that genuinely need things we don't
            have yet (translations, wearable integration). */}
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
              icon="heart-outline"
              label="Heart rate zones"
              hint="Wearable integration"
              onPress={() => notImplemented('Heart rate zones')}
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

      {/* Theme picker modal */}
      <Modal
        visible={themePickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setThemePickerVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setThemePickerVisible(false)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Theme</Text>
            {THEME_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={styles.modalOption}
                onPress={() => handleThemeSelect(opt.key)}
                activeOpacity={0.85}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[
                    styles.modalOptionText,
                    themeMode === opt.key && styles.modalOptionTextActive,
                  ]}>
                    {opt.label}
                  </Text>
                  {opt.hint && <Text style={styles.modalOptionHint}>{opt.hint}</Text>}
                </View>
                {themeMode === opt.key && (
                  <Ionicons name="checkmark" size={20} color={Colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* iOS modal time picker */}
      {Platform.OS === 'ios' && timePickerVisible && (
        <Modal transparent animationType="fade" onRequestClose={() => setTimePickerVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <Text style={styles.modalTitle}>Reminder time</Text>
              <DateTimePicker
                value={(() => {
                  const d = new Date();
                  d.setHours(notifyHour, notifyMinute, 0, 0);
                  return d;
                })()}
                mode="time"
                display="spinner"
                textColor={Colors.text}
                themeVariant="dark"
                onChange={handleTimeChange}
              />
              <Button
                title="Done"
                onPress={() => setTimePickerVisible(false)}
                size="md"
                style={{ marginHorizontal: Spacing.md, marginTop: Spacing.sm, marginBottom: Spacing.md }}
              />
            </View>
          </View>
        </Modal>
      )}
      {Platform.OS === 'android' && timePickerVisible && (
        <DateTimePicker
          value={(() => {
            const d = new Date();
            d.setHours(notifyHour, notifyMinute, 0, 0);
            return d;
          })()}
          mode="time"
          display="default"
          onChange={handleTimeChange}
        />
      )}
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
  stravaAction: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },
  stravaActionDisconnect: {
    color: Colors.textMuted,
    fontWeight: FontWeight.semibold,
  },
  stravaError: {
    color: Colors.error,
    fontSize: FontSize.caption,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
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
  modalOptionHint: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: 2,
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
