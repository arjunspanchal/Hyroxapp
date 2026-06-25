import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button } from '../src/components/Button';
import { api } from '../src/lib/api';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
  HyroxStations,
} from '../src/lib/constants';
import type { RaceAnalysis, RaceResult } from '../src/types';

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

// Parse "MM:SS" → seconds. Returns null if invalid.
function parseMinSec(input: string): number | null {
  if (!input) return null;
  const parts = input.split(':');
  if (parts.length !== 2) return null;
  const mins = parseInt(parts[0], 10);
  const secs = parseInt(parts[1], 10);
  if (isNaN(mins) || isNaN(secs) || mins < 0 || secs < 0 || secs >= 60) return null;
  return mins * 60 + secs;
}

// Parse "H:MM:SS" → seconds. Also accepts "MM:SS" (no hours).
function parseHourMinSec(input: string): number | null {
  if (!input) return null;
  const parts = input.split(':');
  if (parts.length === 2) return parseMinSec(input);
  if (parts.length !== 3) return null;
  const hours = parseInt(parts[0], 10);
  const mins = parseInt(parts[1], 10);
  const secs = parseInt(parts[2], 10);
  if (isNaN(hours) || isNaN(mins) || isNaN(secs)) return null;
  if (hours < 0 || mins < 0 || mins >= 60 || secs < 0 || secs >= 60) return null;
  return hours * 3600 + mins * 60 + secs;
}

export default function RaceInputScreen() {
  const [raceName, setRaceName] = useState('');
  // A race result is a PAST date; default to today and cap at today.
  const [raceDate, setRaceDate] = useState(toIsoDate(new Date()));
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [totalTime, setTotalTime] = useState('');
  const [stationTimes, setStationTimes] = useState<Record<string, string>>({});
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateStationTime = (station: string, value: string) => {
    setStationTimes((prev) => ({ ...prev, [station]: value }));
  };

  const handleSave = async () => {
    if (!raceName.trim()) {
      Alert.alert('Missing info', 'Please enter a race name.');
      return;
    }
    if (!raceDate.trim()) {
      Alert.alert('Missing info', 'Please enter a race date.');
      return;
    }

    // Parse station times — only include stations with valid input
    const parsedStations: { station: string; time_seconds: number }[] = [];
    for (const station of HyroxStations) {
      const raw = stationTimes[station];
      if (!raw) continue;
      const seconds = parseMinSec(raw);
      if (seconds === null) {
        Alert.alert('Invalid time', `${station}: "${raw}" — use MM:SS format`);
        return;
      }
      parsedStations.push({ station, time_seconds: seconds });
    }

    if (parsedStations.length === 0) {
      Alert.alert('No station times', 'Enter at least one station time to analyze.');
      return;
    }

    const parsedTotalTime = totalTime ? parseHourMinSec(totalTime) : null;
    if (totalTime && parsedTotalTime === null) {
      Alert.alert('Invalid total time', 'Use H:MM:SS format (e.g. 1:25:00)');
      return;
    }

    setSaving(true);
    try {
      const result = await api.post<{ race: RaceResult; analysis: RaceAnalysis[] }>('/api/races', {
        race_name: raceName.trim(),
        race_date: raceDate.trim(),
        total_time: parsedTotalTime || 0,
        station_times: parsedStations,
      });
      // Navigate to analysis screen
      router.replace(`/race-analysis?raceId=${result.race.id}`);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to save race');
    } finally {
      setSaving(false);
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
        <Text style={styles.headerTitle}>ADD RACE RESULT</Text>
        <View style={styles.backButton} />
      </View>
      <View style={styles.headerDivider} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Race Details */}
          <Text style={styles.sectionTitle}>RACE DETAILS</Text>

          <View style={styles.field}>
            <Text style={styles.label}>RACE NAME</Text>
            <TextInput
              style={[styles.input, focusedField === 'name' && styles.inputFocused]}
              value={raceName}
              onChangeText={setRaceName}
              placeholder="e.g. HYROX Bengaluru 2026"
              placeholderTextColor={Colors.textMuted}
              onFocus={() => setFocusedField('name')}
              onBlur={() => setFocusedField(null)}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>RACE DATE</Text>
            <TouchableOpacity
              style={styles.input}
              onPress={() => setDatePickerVisible(true)}
              activeOpacity={0.85}
            >
              <Text style={styles.inputText}>{formatDateDisplay(raceDate)}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>TOTAL TIME (OPTIONAL)</Text>
            <TextInput
              style={[styles.input, focusedField === 'total' && styles.inputFocused]}
              value={totalTime}
              onChangeText={setTotalTime}
              placeholder="1:25:00"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numbers-and-punctuation"
              maxLength={7}
              onFocus={() => setFocusedField('total')}
              onBlur={() => setFocusedField(null)}
            />
            <Text style={styles.hint}>FORMAT: H:MM:SS</Text>
          </View>

          {/* Station Times */}
          <Text style={[styles.sectionTitle, { marginTop: Spacing.lg }]}>STATION TIMES</Text>
          <Text style={styles.sectionSub}>
            Enter your time for each station in MM:SS format.
          </Text>

          {HyroxStations.map((station) => (
            <View key={station} style={styles.field}>
              <Text style={styles.label}>{station.toUpperCase()}</Text>
              <TextInput
                style={[styles.input, focusedField === station && styles.inputFocused]}
                value={stationTimes[station] || ''}
                onChangeText={(v) => updateStationTime(station, v)}
                placeholder="MM:SS"
                placeholderTextColor={Colors.textMuted}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                onFocus={() => setFocusedField(station)}
                onBlur={() => setFocusedField(null)}
              />
            </View>
          ))}

          <Button
            title="Analyze & Save"
            onPress={handleSave}
            loading={saving}
            size="lg"
            style={{ marginTop: Spacing.lg, marginBottom: Spacing.xxl }}
          />
        </ScrollView>

        {Platform.OS === 'ios' && datePickerVisible && (
          <Modal transparent animationType="fade" onRequestClose={() => setDatePickerVisible(false)}>
            <View style={styles.pickerBackdrop}>
              <View style={styles.pickerSheet}>
                <DateTimePicker
                  value={new Date(raceDate + 'T00:00:00')}
                  mode="date"
                  display="spinner"
                  maximumDate={new Date()}
                  textColor={Colors.text}
                  themeVariant="dark"
                  onChange={(_, sel) => sel && setRaceDate(toIsoDate(sel))}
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
            value={new Date(raceDate + 'T00:00:00')}
            mode="date"
            display="default"
            maximumDate={new Date()}
            onChange={(event, sel) => {
              setDatePickerVisible(false);
              if (sel && event.type === 'set') setRaceDate(toIsoDate(sel));
            }}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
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

  // Sections
  sectionTitle: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
  },
  sectionSub: {
    color: Colors.textMuted,
    fontSize: FontSize.body,
    marginBottom: Spacing.md,
  },

  // Fields
  field: {
    marginBottom: Spacing.md,
  },
  label: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    marginBottom: Spacing.xs,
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
  inputFocused: {
    borderColor: Colors.primary,
  },
  inputText: { color: Colors.text, fontSize: FontSize.bodyLarge },
  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  pickerSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    paddingTop: Spacing.md,
  },
  hint: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1,
    marginTop: Spacing.xs,
  },
});
