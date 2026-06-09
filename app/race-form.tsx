import React, { useEffect, useState } from 'react';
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
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';
import { Button } from '../src/components/Button';
import { useUserPreferences, type UpcomingRace } from '../src/hooks/useUserPreferences';

const DIVISIONS: Array<UpcomingRace['division']> = ['Open', 'Pro', 'Doubles', 'Relay'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function formatDateDisplay(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
function uuid(): string {
  // Simple non-crypto UUID v4-ish for client-only ids.
  const rnd = (n: number) =>
    [...Array(n)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${rnd(8)}-${rnd(4)}-${rnd(4)}-${rnd(4)}-${rnd(12)}`;
}

export default function RaceFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = typeof params.id === 'string' ? params.id : null;
  const { prefs, update } = useUserPreferences();

  const existing = editId
    ? (prefs.upcoming_races ?? []).find((r) => r.id === editId) ?? null
    : null;

  const [name, setName] = useState<string>(existing?.name ?? '');
  const [date, setDate] = useState<string>(existing?.date ?? toIsoDate(new Date()));
  const [city, setCity] = useState<string>(existing?.city ?? '');
  const [division, setDivision] = useState<UpcomingRace['division']>(existing?.division ?? 'Open');
  const [datePickerVisible, setDatePickerVisible] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (existing) {
      setName(existing.name);
      setDate(existing.date);
      setCity(existing.city ?? '');
      setDivision(existing.division ?? 'Open');
    }
  }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Add a race name', 'e.g. HYROX Bengaluru 2026');
      return;
    }
    setSaving(true);
    try {
      const list = [...(prefs.upcoming_races ?? [])];
      const newRace: UpcomingRace = {
        id: editId ?? uuid(),
        name: name.trim(),
        date,
        city: city.trim() || null,
        division,
        role: 'upcoming',
      };
      const idx = list.findIndex((r) => r.id === newRace.id);
      if (idx >= 0) list[idx] = newRace;
      else list.push(newRace);
      await update({ upcoming_races: list });
      router.back();
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Try again.');
    } finally {
      setSaving(false);
    }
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
        <Text style={styles.headerTitle}>{editId ? 'Edit race' : 'Add race'}</Text>
        <View style={styles.headerBtn} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.section}>
            <Text style={styles.label}>Race name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. HYROX Bengaluru 2026"
              placeholderTextColor={Colors.textMuted}
              autoFocus={!editId}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Date</Text>
            <TouchableOpacity
              style={styles.input}
              onPress={() => setDatePickerVisible(true)}
              activeOpacity={0.85}
            >
              <Text style={styles.inputText}>{formatDateDisplay(date)}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>City (optional)</Text>
            <TextInput
              style={styles.input}
              value={city}
              onChangeText={setCity}
              placeholder="e.g. Bengaluru"
              placeholderTextColor={Colors.textMuted}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Division</Text>
            <View style={styles.divisionRow}>
              {DIVISIONS.map((d) => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setDivision(d)}
                  style={[styles.divChip, division === d && styles.divChipActive]}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.divChipText, division === d && styles.divChipTextActive]}>
                    {d}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.helper}>
            <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
            <Text style={styles.helperText}>
              This race won't change your active training plan. It's a calendar entry — when it's
              time to anchor your plan to this race, use "Edit details" on the Races screen.
            </Text>
          </View>
        </ScrollView>

        {Platform.OS === 'ios' && datePickerVisible && (
          <Modal transparent animationType="fade" onRequestClose={() => setDatePickerVisible(false)}>
            <View style={styles.pickerBackdrop}>
              <View style={styles.pickerSheet}>
                <DateTimePicker
                  value={new Date(date + 'T00:00:00')}
                  mode="date"
                  display="spinner"
                  minimumDate={new Date()}
                  textColor={Colors.text}
                  themeVariant="dark"
                  onChange={(_, sel) => sel && setDate(toIsoDate(sel))}
                />
                <Button
                  title="Done"
                  onPress={() => setDatePickerVisible(false)}
                  size="md"
                  style={{ marginHorizontal: Spacing.md, marginBottom: Spacing.md }}
                />
              </View>
            </View>
          </Modal>
        )}
        {Platform.OS === 'android' && datePickerVisible && (
          <DateTimePicker
            value={new Date(date + 'T00:00:00')}
            mode="date"
            display="default"
            minimumDate={new Date()}
            onChange={(event, sel) => {
              setDatePickerVisible(false);
              if (sel && event.type === 'set') setDate(toIsoDate(sel));
            }}
          />
        )}

        <View style={styles.footer}>
          <Button
            title={editId ? 'Save changes' : 'Save race'}
            onPress={handleSave}
            loading={saving}
            size="lg"
            style={{ width: '100%' }}
          />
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
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
  },
  scroll: { padding: Spacing.md, paddingBottom: Spacing.xxl },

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
  inputText: { color: Colors.text, fontSize: FontSize.bodyLarge },

  divisionRow: { flexDirection: 'row', gap: Spacing.xs + 2, flexWrap: 'wrap' },
  divChip: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  divChipActive: {
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primary,
  },
  divChipText: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  divChipTextActive: { color: Colors.primary },

  helper: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceTint,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
    alignItems: 'flex-start',
  },
  helperText: { color: Colors.textSecondary, fontSize: FontSize.caption, lineHeight: 18, flex: 1 },

  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  pickerSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    paddingTop: Spacing.md,
  },

  footer: {
    padding: Spacing.md,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
