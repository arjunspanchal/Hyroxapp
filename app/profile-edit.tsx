import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Picker } from '@react-native-picker/picker';
import { useAuth } from '../src/context/AuthContext';
import { useProfile } from '../src/hooks/useProfile';
import { api } from '../src/lib/api';
import { pickAndUploadAvatar } from '../src/lib/avatar';
import { Button } from '../src/components/Button';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';

// ── Date helpers ─────────────────────────────────────────────────────────
// Stored format: ISO `YYYY-MM-DD` (Supabase + DB friendly)
// Display format: "15 Jan 1990"
function parseIsoDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}
function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function formatDateDisplay(iso: string | null | undefined): string {
  const d = parseIsoDate(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}
function clampDate(d: Date, min?: Date, max?: Date): Date {
  let out = d;
  if (min && out.getTime() < min.getTime()) out = min;
  if (max && out.getTime() > max.getTime()) out = max;
  return out;
}

const GENDER_OPTIONS = ['Male', 'Female', 'Other', 'Prefer not to say'];

export default function EditProfileScreen() {
  const { user } = useAuth();
  const { profile, loading: profileLoading, update, refresh } = useProfile();

  const [fullName, setFullName] = useState<string>('');
  const [dob, setDob] = useState<string>('');
  const [gender, setGender] = useState<string>('');
  const [daysPerWeek, setDaysPerWeek] = useState<string>('4');
  const [fiveKTime, setFiveKTime] = useState<string>('');
  const [raceDate, setRaceDate] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // Populate form once the profile row loads
  React.useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || '');
    setDob(profile.date_of_birth || '');
    setGender(profile.gender || '');
    setDaysPerWeek(String(profile.days_per_week || 4));
    setFiveKTime(
      profile.most_recent_5km_pr_seconds
        ? `${Math.floor(profile.most_recent_5km_pr_seconds / 60)}:${(profile.most_recent_5km_pr_seconds % 60).toString().padStart(2, '0')}`
        : ''
    );
    setRaceDate(profile.race_date || '');
    setAvatarUrl(profile.avatar_url || null);
  }, [profile]);

  const [genderModalVisible, setGenderModalVisible] = useState(false);
  const [dobPickerVisible, setDobPickerVisible] = useState(false);
  const [racePickerVisible, setRacePickerVisible] = useState(false);
  const [fiveKPickerVisible, setFiveKPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const firstInitial = (fullName || user?.email || 'A').charAt(0).toUpperCase();

  const handleSave = async () => {
    // Parse 5K time from MM:SS to seconds
    let fiveKSeconds: number | null = null;
    if (fiveKTime.trim()) {
      const parts = fiveKTime.split(':');
      if (parts.length === 2) {
        fiveKSeconds = parseInt(parts[0]) * 60 + parseInt(parts[1]);
        if (isNaN(fiveKSeconds)) fiveKSeconds = null;
      }
    }

    setSaving(true);
    try {
      await update({
        full_name: fullName.trim() || null,
        date_of_birth: dob.trim() || null,
        gender: gender || null,
        days_per_week: parseInt(daysPerWeek) || 4,
        race_date: raceDate.trim() || null,
      });
      // 5K time is now a PR record, not a profile column. Save iff the
      // input changed from the most recent PR (avoids creating a fresh
      // record on every save). The unique constraint on (user_id,
      // pr_definition_id, achieved_on) means a same-day re-save returns
      // 409, which we treat as success.
      if (fiveKSeconds !== null && fiveKSeconds !== profile?.most_recent_5km_pr_seconds) {
        const today = new Date();
        const achievedOn = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        try {
          await api.post('/api/prs', {
            definition_slug: '5km_run',
            value: fiveKSeconds,
            achieved_on: achievedOn,
          });
        } catch (prErr: any) {
          // INTENTIONAL: same-day duplicate-date 409s are silently
          // swallowed. v1 accepted behavior — if the user resaves their
          // 5K twice in one day with different values, only the first
          // wins. They can override via the PR Library history (PR-B)
          // by deleting the first record. Not a bug.
          if (!String(prErr?.message || '').includes('duplicate_date')) {
            console.warn('5K PR save failed:', prErr?.message);
          }
        }
      }
      Alert.alert('Saved', 'Your profile has been updated.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarPress = async () => {
    if (!user) return;
    setUploadingAvatar(true);
    try {
      const newUrl = await pickAndUploadAvatar(user.id);
      if (newUrl) {
        setAvatarUrl(newUrl);
        // avatar.ts already persisted to profiles; refresh cache so other screens pick it up
        refresh();
      }
    } catch (error: any) {
      Alert.alert('Upload failed', error.message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={26} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>EDIT PROFILE</Text>
        <View style={styles.backButton} />
      </View>
      <View style={styles.headerDivider} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Avatar */}
          <View style={styles.avatarWrapper}>
            <TouchableOpacity
              style={styles.avatarRing}
              onPress={handleAvatarPress}
              activeOpacity={0.85}
              disabled={uploadingAvatar}
            >
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarInitial}>{firstInitial}</Text>
                </View>
              )}
              <View style={styles.editIcon}>
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color={Colors.black} />
                ) : (
                  <Ionicons name="pencil" size={14} color={Colors.black} />
                )}
              </View>
            </TouchableOpacity>
          </View>

          {/* Name */}
          <View style={styles.field}>
            <Text style={styles.label}>NAME</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Your name"
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="words"
            />
          </View>

          {/* Email (read-only) */}
          <View style={styles.field}>
            <Text style={styles.label}>EMAIL</Text>
            <View style={[styles.input, styles.inputDisabled]}>
              <Text style={styles.inputDisabledText}>{user?.email || ''}</Text>
              <Ionicons name="lock-closed" size={14} color={Colors.textMuted} />
            </View>
          </View>

          {/* Date of Birth */}
          <View style={styles.field}>
            <Text style={styles.label}>DATE OF BIRTH</Text>
            <TouchableOpacity
              style={[styles.input, styles.inputPicker]}
              onPress={() => setDobPickerVisible(true)}
              activeOpacity={0.85}
            >
              <Text style={[styles.inputText, !dob && styles.inputPlaceholder]}>
                {dob ? formatDateDisplay(dob) : 'Select date'}
              </Text>
              <Ionicons name="calendar-outline" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Gender */}
          <View style={styles.field}>
            <Text style={styles.label}>GENDER</Text>
            <TouchableOpacity
              style={[styles.input, styles.inputPicker]}
              onPress={() => setGenderModalVisible(true)}
              activeOpacity={0.85}
            >
              <Text style={[styles.inputText, !gender && styles.inputPlaceholder]}>
                {gender || 'Select...'}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Training — Days per week */}
          <View style={styles.field}>
            <Text style={styles.label}>DAYS PER WEEK</Text>
            <TextInput
              style={styles.input}
              value={daysPerWeek}
              onChangeText={setDaysPerWeek}
              placeholder="4"
              placeholderTextColor={Colors.textMuted}
              keyboardType="number-pad"
              maxLength={1}
            />
          </View>

          {/* Training — 5K time */}
          <View style={styles.field}>
            <Text style={styles.label}>5K TIME</Text>
            <TouchableOpacity
              style={[styles.input, styles.inputPicker]}
              onPress={() => setFiveKPickerVisible(true)}
              activeOpacity={0.85}
            >
              <Text style={[styles.inputText, !fiveKTime && styles.inputPlaceholder]}>
                {fiveKTime || 'Select time'}
              </Text>
              <Ionicons name="time-outline" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Training — Race date */}
          <View style={styles.field}>
            <Text style={styles.label}>RACE DATE</Text>
            <TouchableOpacity
              style={[styles.input, styles.inputPicker]}
              onPress={() => setRacePickerVisible(true)}
              activeOpacity={0.85}
            >
              <Text style={[styles.inputText, !raceDate && styles.inputPlaceholder]}>
                {raceDate ? formatDateDisplay(raceDate) : 'Select date'}
              </Text>
              <Ionicons name="calendar-outline" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Save */}
          <Button
            title="Save Changes"
            onPress={handleSave}
            loading={saving}
            size="lg"
            style={{ marginTop: Spacing.xl }}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Date of Birth Picker Modal */}
      <DatePickerModal
        visible={dobPickerVisible}
        title="DATE OF BIRTH"
        value={startOfDay(parseIsoDate(dob) || new Date(1995, 0, 1))}
        maximumDate={startOfDay(new Date())}
        minimumDate={startOfDay(new Date(1920, 0, 1))}
        onClose={() => setDobPickerVisible(false)}
        onConfirm={(d) => {
          setDob(toIsoDate(d));
          setDobPickerVisible(false);
        }}
      />

      {/* Race Date Picker Modal */}
      <DatePickerModal
        visible={racePickerVisible}
        title="RACE DATE"
        value={startOfDay(parseIsoDate(raceDate) || new Date())}
        minimumDate={startOfDay(new Date())}
        maximumDate={startOfDay(new Date(new Date().getFullYear() + 3, 11, 31))}
        onClose={() => setRacePickerVisible(false)}
        onConfirm={(d) => {
          setRaceDate(toIsoDate(d));
          setRacePickerVisible(false);
        }}
      />

      {/* 5K Time Picker Modal */}
      <TimePickerModal
        visible={fiveKPickerVisible}
        title="5K TIME"
        initialMinutes={fiveKTime ? parseInt(fiveKTime.split(':')[0]) || 25 : 25}
        initialSeconds={fiveKTime ? parseInt(fiveKTime.split(':')[1]) || 0 : 0}
        onClose={() => setFiveKPickerVisible(false)}
        onConfirm={(m, s) => {
          setFiveKTime(`${m}:${s.toString().padStart(2, '0')}`);
          setFiveKPickerVisible(false);
        }}
      />

      {/* Gender Picker Modal */}
      <Modal visible={genderModalVisible} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setGenderModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>SELECT GENDER</Text>
            {GENDER_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option}
                style={[
                  styles.modalOption,
                  gender === option && styles.modalOptionActive,
                ]}
                onPress={() => {
                  setGender(option);
                  setGenderModalVisible(false);
                }}
                activeOpacity={0.85}
              >
                <Text style={[
                  styles.modalOptionText,
                  gender === option && styles.modalOptionTextActive,
                ]}>
                  {option}
                </Text>
                {gender === option && (
                  <Ionicons name="checkmark" size={20} color={Colors.black} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

// ── Date Picker Modal ───────────────────────────────────────────────────
function DatePickerModal({
  visible,
  title,
  value,
  minimumDate,
  maximumDate,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  value: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  onClose: () => void;
  onConfirm: (d: Date) => void;
}) {
  const [tempDate, setTempDate] = useState<Date>(
    clampDate(value, minimumDate, maximumDate)
  );

  // Re-sync when re-opening
  React.useEffect(() => {
    if (visible) setTempDate(clampDate(value, minimumDate, maximumDate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Android native picker opens as a dialog directly
  if (Platform.OS === 'android') {
    if (!visible) return null;
    return (
      <DateTimePicker
        value={value}
        mode="date"
        display="calendar"
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onChange={(event: DateTimePickerEvent, selected?: Date) => {
          if (event.type === 'set' && selected) {
            onConfirm(selected);
          } else {
            onClose();
          }
        }}
      />
    );
  }

  // iOS: custom modal with inline calendar + Done button
  return (
    <Modal visible={visible} transparent animationType="fade">
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity activeOpacity={1} onPress={() => {}}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{title}</Text>
            <View style={styles.datePickerWrap}>
              <DateTimePicker
                value={tempDate}
                mode="date"
                display="inline"
                themeVariant="dark"
                accentColor={Colors.primary}
                textColor={Colors.text}
                minimumDate={minimumDate}
                maximumDate={maximumDate}
                onChange={(_e: DateTimePickerEvent, selected?: Date) => {
                  if (selected) setTempDate(selected);
                }}
              />
            </View>
            <View style={styles.datePickerActions}>
              <TouchableOpacity
                style={[styles.datePickerBtn, styles.datePickerBtnGhost]}
                onPress={onClose}
                activeOpacity={0.85}
              >
                <Text style={styles.datePickerBtnGhostText}>CANCEL</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.datePickerBtn, styles.datePickerBtnPrimary]}
                onPress={() => onConfirm(tempDate)}
                activeOpacity={0.85}
              >
                <Text style={styles.datePickerBtnPrimaryText}>DONE</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

// ── Time Picker Modal (MM:SS) ───────────────────────────────────────────
function TimePickerModal({
  visible,
  title,
  initialMinutes,
  initialSeconds,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  initialMinutes: number;
  initialSeconds: number;
  onClose: () => void;
  onConfirm: (minutes: number, seconds: number) => void;
}) {
  const [minutes, setMinutes] = useState<number>(initialMinutes);
  const [seconds, setSeconds] = useState<number>(initialSeconds);

  React.useEffect(() => {
    if (visible) {
      setMinutes(initialMinutes);
      setSeconds(initialSeconds);
    }
  }, [visible]);

  // 10–60 minutes (5K range), 0–59 seconds
  const minuteOptions = Array.from({ length: 51 }, (_, i) => i + 10);
  const secondOptions = Array.from({ length: 60 }, (_, i) => i);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity activeOpacity={1} onPress={() => {}}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{title}</Text>

            <View style={styles.timePickerRow}>
              <View style={styles.timePickerCol}>
                <Text style={styles.timePickerLabel}>MIN</Text>
                <Picker
                  selectedValue={minutes}
                  onValueChange={(v) => setMinutes(Number(v))}
                  style={styles.wheelPicker}
                  itemStyle={styles.wheelItem}
                >
                  {minuteOptions.map((m) => (
                    <Picker.Item
                      key={m}
                      label={String(m)}
                      value={m}
                      color={Colors.text}
                    />
                  ))}
                </Picker>
              </View>

              <Text style={styles.timePickerSeparator}>:</Text>

              <View style={styles.timePickerCol}>
                <Text style={styles.timePickerLabel}>SEC</Text>
                <Picker
                  selectedValue={seconds}
                  onValueChange={(v) => setSeconds(Number(v))}
                  style={styles.wheelPicker}
                  itemStyle={styles.wheelItem}
                >
                  {secondOptions.map((s) => (
                    <Picker.Item
                      key={s}
                      label={s.toString().padStart(2, '0')}
                      value={s}
                      color={Colors.text}
                    />
                  ))}
                </Picker>
              </View>
            </View>

            <View style={styles.datePickerActions}>
              <TouchableOpacity
                style={[styles.datePickerBtn, styles.datePickerBtnGhost]}
                onPress={onClose}
                activeOpacity={0.85}
              >
                <Text style={styles.datePickerBtnGhostText}>CANCEL</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.datePickerBtn, styles.datePickerBtnPrimary]}
                onPress={() => onConfirm(minutes, seconds)}
                activeOpacity={0.85}
              >
                <Text style={styles.datePickerBtnPrimaryText}>DONE</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.black,
    letterSpacing: 2,
  },
  headerDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },

  // Scroll
  scroll: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },

  // Avatar
  avatarWrapper: {
    alignItems: 'center',
    marginVertical: Spacing.lg,
  },
  avatarRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarImage: {
    width: 108,
    height: 108,
    borderRadius: 54,
  },
  avatarPlaceholder: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: Colors.primary,
    fontSize: FontSize.hero,
    fontWeight: FontWeight.black,
  },
  editIcon: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.background,
  },

  // Fields
  field: {
    marginBottom: Spacing.lg,
  },
  label: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    marginBottom: Spacing.sm,
  },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md - 2,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    borderWidth: 2,
    borderColor: Colors.border,
    minHeight: 52,
  },
  inputDisabled: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputDisabledText: {
    color: Colors.textSecondary,
    fontSize: FontSize.bodyLarge,
    flex: 1,
  },
  inputPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputText: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
  },
  inputPlaceholder: {
    color: Colors.textMuted,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalContent: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderTopWidth: 3,
    borderTopColor: Colors.primary,
  },
  modalTitle: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  modalOptionActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  modalOptionText: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
  },
  modalOptionTextActive: {
    color: Colors.black,
  },

  // Date picker
  datePickerWrap: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  datePickerActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  datePickerBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePickerBtnGhost: {
    borderWidth: 2,
    borderColor: Colors.border,
  },
  datePickerBtnGhostText: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
  },
  datePickerBtnPrimary: {
    backgroundColor: Colors.primary,
  },
  datePickerBtnPrimaryText: {
    color: Colors.black,
    fontSize: FontSize.body,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
  },

  // Time picker (MM:SS wheels)
  timePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  timePickerCol: {
    flex: 1,
    alignItems: 'center',
  },
  timePickerLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    marginBottom: Spacing.xs,
  },
  timePickerSeparator: {
    color: Colors.primary,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
    marginTop: Spacing.md,
  },
  wheelPicker: {
    width: '100%',
    height: Platform.OS === 'ios' ? 180 : 60,
  },
  wheelItem: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
  },
});
