import React, { useEffect, useMemo, useState } from 'react';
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
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
} from '../src/lib/constants';
import { Button } from '../src/components/Button';
import { api } from '../src/lib/api';
import { usePRs } from '../src/hooks/usePRs';
import { formatPRValue } from '../src/components/PRRow';
import type {
  PRCategoryKey,
  PRDefinitionOverview,
  PRHistoryResponse,
  PRRecord,
  PRUnit,
} from '../src/types';

// ── value parsing per unit ─────────────────────────────────────────────

function parseValueByUnit(input: string, unit: PRUnit): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (unit === 'seconds') {
    // Accept "MM:SS" or "HH:MM:SS"
    const parts = trimmed.split(':').map((p) => p.trim());
    if (parts.length === 1) {
      const n = parseInt(parts[0], 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    if (parts.length === 2) {
      const m = parseInt(parts[0], 10);
      const s = parseInt(parts[1], 10);
      if (!Number.isFinite(m) || !Number.isFinite(s)) return null;
      const total = m * 60 + s;
      return total > 0 ? total : null;
    }
    if (parts.length === 3) {
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const s = parseInt(parts[2], 10);
      if (![h, m, s].every(Number.isFinite)) return null;
      const total = h * 3600 + m * 60 + s;
      return total > 0 ? total : null;
    }
    return null;
  }
  if (unit === 'kg') {
    const v = parseFloat(trimmed);
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  // reps
  const v = parseInt(trimmed, 10);
  return Number.isFinite(v) && v > 0 ? v : null;
}

function placeholderForUnit(unit: PRUnit): string {
  if (unit === 'seconds') return 'mm:ss (e.g. 21:30)';
  if (unit === 'kg') return 'kilograms (e.g. 120 or 120.5)';
  return 'reps (e.g. 25)';
}

function keyboardForUnit(unit: PRUnit): 'numeric' | 'decimal-pad' | 'numbers-and-punctuation' {
  if (unit === 'seconds') return 'numbers-and-punctuation';
  if (unit === 'kg') return 'decimal-pad';
  return 'numeric';
}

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

// ── screen ─────────────────────────────────────────────────────────────

const CATEGORY_OPTIONS: Array<{ key: PRCategoryKey; label: string }> = [
  { key: 'running', label: 'Running' },
  { key: 'station', label: 'Station' },
  { key: 'strength', label: 'Strength' },
];

export default function AddPRScreen() {
  const params = useLocalSearchParams<{
    category?: string;
    slug?: string;
    edit_id?: string;
  }>();
  const { library, loading: libLoading } = usePRs();

  // Form state
  const [category, setCategory] = useState<PRCategoryKey | null>(
    isPRCategory(params.category) ? params.category : null
  );
  const [slug, setSlug] = useState<string | null>(typeof params.slug === 'string' ? params.slug : null);
  const [valueInput, setValueInput] = useState<string>('');
  const [date, setDate] = useState<string>(toIsoDate(new Date()));
  const [notes, setNotes] = useState<string>('');
  const [datePickerVisible, setDatePickerVisible] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // Edit mode: pre-fill from existing record.
  const editId = typeof params.edit_id === 'string' ? params.edit_id : null;
  const [editLoading, setEditLoading] = useState<boolean>(!!editId);

  // Derive the selected definition from library
  const selectedDef = useMemo<PRDefinitionOverview | null>(() => {
    if (!library || !slug) return null;
    for (const cat of library.categories) {
      for (const def of cat.definitions) {
        if (def.slug === slug) return def;
      }
    }
    return null;
  }, [library, slug]);

  // When a slug is given but no category, infer the category from the library.
  useEffect(() => {
    if (slug && !category && library) {
      for (const cat of library.categories) {
        for (const def of cat.definitions) {
          if (def.slug === slug) {
            setCategory(cat.category);
            return;
          }
        }
      }
    }
  }, [slug, category, library]);

  // Load existing record for edit mode.
  useEffect(() => {
    if (!editId || !slug) {
      setEditLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const r = await api.get<PRHistoryResponse>(`/api/prs/${slug}`);
        if (cancelled) return;
        const rec = r.records.find((x) => x.id === editId);
        if (rec) {
          // Pre-fill value formatted for the unit.
          setValueInput(formatValueForInput(rec.value, r.definition.unit));
          setDate(rec.achieved_on);
          setNotes(rec.notes ?? '');
        }
      } catch {
        /* surfaced via Save when user submits */
      } finally {
        if (!cancelled) setEditLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editId, slug]);

  const filteredDefinitions = useMemo<PRDefinitionOverview[]>(() => {
    if (!library || !category) return [];
    return library.categories.find((c) => c.category === category)?.definitions ?? [];
  }, [library, category]);

  const handleSave = async () => {
    if (!selectedDef) return;
    const value = parseValueByUnit(valueInput, selectedDef.unit);
    if (value === null) {
      Alert.alert('Invalid value', `Please enter a valid ${selectedDef.unit} value.`);
      return;
    }

    // Worse-than-current confirm (skip on edit if value is unchanged).
    const current = selectedDef.current?.value;
    const isWorse =
      current != null &&
      (selectedDef.better_when === 'lower' ? value > current : value < current);
    if (isWorse && !editId) {
      const proceed = await new Promise<boolean>((resolve) => {
        const verb = selectedDef.better_when === 'lower' ? 'slower' : 'lower';
        Alert.alert(
          'Save anyway?',
          `This is ${verb} than your current PR (${formatPRValue(current!, selectedDef.unit)}).`,
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Save anyway', style: 'destructive', onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) }
        );
      });
      if (!proceed) return;
    }

    setSaving(true);
    try {
      if (editId) {
        await api.patch(`/api/prs/${editId}`, {
          value,
          achieved_on: date,
          notes: notes.trim() || null,
        });
      } else {
        await api.post('/api/prs', {
          definition_slug: selectedDef.slug,
          value,
          achieved_on: date,
          notes: notes.trim() || null,
        });
      }
      router.back();
    } catch (e: any) {
      const msg = String(e?.message ?? '');
      if (msg.includes('duplicate_date')) {
        Alert.alert(
          'Already a record on that date',
          'You already have a PR recorded for that date. Edit the existing one instead.'
        );
      } else {
        Alert.alert('Could not save', msg || 'Try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const onDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setDatePickerVisible(false);
    if (event.type === 'set' && selected) {
      setDate(toIsoDate(selected));
    } else if (event.type === 'dismissed') {
      // no-op
    }
  };

  const heroTitle = editId ? 'Edit PR' : 'Add PR';
  const isReady = !!selectedDef && valueInput.trim().length > 0 && !saving && !editLoading;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />

      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.topBarBtn}>
          <Ionicons name="close" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>{heroTitle}</Text>
        <View style={styles.topBarBtn} />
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
          {libLoading || editLoading ? (
            <View style={{ alignItems: 'center', padding: Spacing.lg }}>
              <ActivityIndicator color={Colors.primary} />
            </View>
          ) : (
            <>
              {/* Step 1: Category — only shown if not locked via slug */}
              {!editId && !params.slug && (
                <View style={styles.section}>
                  <Text style={styles.label}>Category</Text>
                  <View style={styles.pillRow}>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <TouchableOpacity
                        key={opt.key}
                        onPress={() => {
                          setCategory(opt.key);
                          setSlug(null);
                          setValueInput('');
                        }}
                        style={[
                          styles.pill,
                          category === opt.key && styles.pillActive,
                        ]}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            category === opt.key && styles.pillTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Step 2: PR within the category — only shown if not locked via slug */}
              {!editId && !params.slug && category && (
                <View style={styles.section}>
                  <Text style={styles.label}>PR</Text>
                  <View style={styles.prList}>
                    {filteredDefinitions.map((def) => (
                      <TouchableOpacity
                        key={def.slug}
                        onPress={() => {
                          setSlug(def.slug);
                          setValueInput('');
                        }}
                        style={[
                          styles.prOption,
                          slug === def.slug && styles.prOptionActive,
                        ]}
                        activeOpacity={0.85}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.prOptionName,
                              slug === def.slug && styles.prOptionNameActive,
                            ]}
                          >
                            {def.display_name}
                          </Text>
                          {def.current ? (
                            <Text style={styles.prOptionMeta}>
                              Current: {formatPRValue(def.current.value, def.unit)}
                            </Text>
                          ) : null}
                        </View>
                        {slug === def.slug && (
                          <Ionicons name="checkmark" size={18} color={Colors.primary} />
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Locked PR display (slug param OR edit mode) */}
              {selectedDef && (editId || params.slug) && (
                <View style={styles.section}>
                  <Text style={styles.label}>PR</Text>
                  <View style={styles.lockedPr}>
                    <Text style={styles.lockedPrName}>{selectedDef.display_name}</Text>
                    {selectedDef.current ? (
                      <Text style={styles.lockedPrMeta}>
                        Current: {formatPRValue(selectedDef.current.value, selectedDef.unit)}
                      </Text>
                    ) : (
                      <Text style={styles.lockedPrMeta}>No prior record</Text>
                    )}
                  </View>
                </View>
              )}

              {/* Step 3: Value + Date + Notes — visible once a definition is selected */}
              {selectedDef && (
                <>
                  <View style={styles.section}>
                    <Text style={styles.label}>
                      Value {selectedDef.unit === 'kg' ? '(kg)' : selectedDef.unit === 'reps' ? '(reps)' : ''}
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={valueInput}
                      onChangeText={setValueInput}
                      placeholder={placeholderForUnit(selectedDef.unit)}
                      placeholderTextColor={Colors.textMuted}
                      keyboardType={keyboardForUnit(selectedDef.unit)}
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
                      <Text style={styles.dateText}>{formatDateDisplay(date)}</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.section}>
                    <Text style={styles.label}>Notes (optional)</Text>
                    <TextInput
                      style={[styles.input, styles.notes]}
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="How did it feel?"
                      placeholderTextColor={Colors.textMuted}
                      multiline
                    />
                  </View>
                </>
              )}
            </>
          )}
        </ScrollView>

        {/* iOS modal picker */}
        {Platform.OS === 'ios' && datePickerVisible && (
          <Modal transparent animationType="fade" onRequestClose={() => setDatePickerVisible(false)}>
            <View style={styles.iosPickerBackdrop}>
              <View style={styles.iosPickerSheet}>
                <DateTimePicker
                  value={new Date(date + 'T00:00:00')}
                  mode="date"
                  display="spinner"
                  maximumDate={new Date()}
                  textColor={Colors.text}
                  themeVariant="dark"
                  onChange={(_, sel) => sel && setDate(toIsoDate(sel))}
                />
                <Button title="Done" onPress={() => setDatePickerVisible(false)} size="md" style={{ marginHorizontal: Spacing.md, marginBottom: Spacing.md }} />
              </View>
            </View>
          </Modal>
        )}
        {Platform.OS === 'android' && datePickerVisible && (
          <DateTimePicker
            value={new Date(date + 'T00:00:00')}
            mode="date"
            display="default"
            maximumDate={new Date()}
            onChange={onDateChange}
          />
        )}

        <View style={styles.footer}>
          <Button
            title={editId ? 'Save changes' : 'Save PR'}
            onPress={handleSave}
            loading={saving}
            disabled={!isReady}
            size="lg"
            style={{ width: '100%' }}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function isPRCategory(s: string | undefined): s is PRCategoryKey {
  return s === 'running' || s === 'station' || s === 'strength';
}

function formatValueForInput(value: number, unit: PRUnit): string {
  if (unit === 'seconds') {
    const m = Math.floor(value / 60);
    const s = Math.floor(value % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }
  if (unit === 'kg') {
    return `${value % 1 === 0 ? value.toFixed(0) : value.toFixed(1)}`;
  }
  return `${value}`;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  topBarBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topBarTitle: {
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

  pillRow: { flexDirection: 'row', gap: Spacing.xs + 2 },
  pill: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  pillActive: {
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primary,
  },
  pillText: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  pillTextActive: { color: Colors.primary },

  prList: { gap: 4 },
  prOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  prOptionActive: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.primary,
  },
  prOptionName: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  prOptionNameActive: { color: Colors.primary },
  prOptionMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },

  lockedPr: {
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primaryMuted,
  },
  lockedPrName: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold },
  lockedPrMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },

  input: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
  },
  dateText: { color: Colors.text, fontSize: FontSize.bodyLarge },
  notes: { minHeight: 80, textAlignVertical: 'top' },

  iosPickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  iosPickerSheet: {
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
