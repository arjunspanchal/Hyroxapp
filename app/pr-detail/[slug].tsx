import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';
import { usePRDetail } from '../../src/hooks/usePRDetail';
import { SparkLine } from '../../src/components/SparkLine';
import { formatPRValue, formatPRDate } from '../../src/components/PRRow';
import type { PRRecord } from '../../src/types';

export default function PRDetailScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : null;
  const { history, loading, error, remove } = usePRDetail(slug);

  const handleAdd = () => {
    if (!slug || !history) return;
    router.push({ pathname: '/add-pr', params: { slug } });
  };

  const handleEdit = (record: PRRecord) => {
    if (!slug) return;
    router.push({
      pathname: '/add-pr',
      params: { slug, edit_id: record.id },
    });
  };

  const handleDelete = (record: PRRecord) => {
    if (!slug) return;
    Alert.alert(
      'Delete record?',
      record.is_current
        ? 'This is your current PR. The next-best record will be promoted automatically.'
        : 'This record will be permanently removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove(record.id);
            } catch (e: any) {
              Alert.alert('Could not delete', e?.message ?? 'Try again.');
            }
          },
        },
      ]
    );
  };

  const unit = history?.definition.unit;
  const sparkValues = history
    ? [...history.records]
        .map((r) => r.value)
        .reverse() // history is desc; sparkline expects oldest→newest
        .slice(-10) // last 10 chronologically
    : [];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn}>
          <Ionicons name="chevron-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {history?.definition.display_name ?? 'PR'}
        </Text>
        <TouchableOpacity onPress={handleAdd} style={styles.headerBtn} activeOpacity={0.7}>
          <Ionicons name="add" size={26} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      {loading && !history ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.centerState}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : !history ? null : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero — current value */}
          {history.records.length > 0 && (
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>Current PR</Text>
              <View style={styles.heroRow}>
                <Text style={styles.heroValue}>
                  {formatPRValue(
                    history.records.find((r) => r.is_current)?.value ?? history.records[0].value,
                    unit!
                  )}
                </Text>
                {sparkValues.length >= 2 && (
                  <SparkLine
                    values={sparkValues}
                    width={88}
                    height={36}
                    betterWhen={history.definition.better_when}
                  />
                )}
              </View>
              <Text style={styles.heroSubtitle}>
                {history.records.length} {history.records.length === 1 ? 'record' : 'records'} ·{' '}
                {history.definition.better_when === 'lower' ? 'Lower is better' : 'Higher is better'}
              </Text>
            </View>
          )}

          {/* History */}
          <Text style={styles.sectionLabel}>History</Text>

          {history.records.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="trophy-outline" size={32} color={Colors.textMuted} />
              <Text style={styles.emptyText}>No records yet</Text>
              <TouchableOpacity onPress={handleAdd} style={styles.emptyButton} activeOpacity={0.85}>
                <Ionicons name="add" size={18} color={Colors.black} />
                <Text style={styles.emptyButtonText}>Add your first record</Text>
              </TouchableOpacity>
            </View>
          ) : (
            history.records.map((record) => (
              <RecordRow
                key={record.id}
                record={record}
                unit={unit!}
                onEdit={() => handleEdit(record)}
                onDelete={() => handleDelete(record)}
              />
            ))
          )}

          <View style={{ height: Spacing.xl }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function RecordRow({
  record,
  unit,
  onEdit,
  onDelete,
}: {
  record: PRRecord;
  unit: 'seconds' | 'kg' | 'reps';
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isManual = record.source === 'manual';
  return (
    <View style={[styles.recordRow, record.is_current && styles.recordRowCurrent]}>
      <View style={{ flex: 1 }}>
        <View style={styles.recordTopLine}>
          <Text style={styles.recordValue}>{formatPRValue(record.value, unit)}</Text>
          {record.is_current && (
            <View style={styles.currentBadge}>
              <Text style={styles.currentBadgeText}>CURRENT</Text>
            </View>
          )}
        </View>
        <Text style={styles.recordMeta}>
          {formatPRDate(record.achieved_on)} · {record.source === 'workout' ? 'From workout' : record.source === 'race' ? 'From race' : 'Manual entry'}
        </Text>
        {record.notes ? <Text style={styles.recordNotes} numberOfLines={2}>{record.notes}</Text> : null}
      </View>
      <View style={styles.recordActions}>
        {isManual && (
          <TouchableOpacity
            onPress={onEdit}
            style={styles.actionBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            activeOpacity={0.7}
          >
            <Ionicons name="create-outline" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={onDelete}
          style={styles.actionBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
        >
          <Ionicons name="trash-outline" size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </View>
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
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
  },
  scroll: { padding: Spacing.md },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.sm },
  errorText: { color: Colors.error, fontSize: FontSize.body },

  hero: {
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primaryMuted,
  },
  heroLabel: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroValue: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 4,
  },

  sectionLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: Spacing.sm,
    marginTop: Spacing.xs,
  },

  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    marginBottom: 4,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  recordRowCurrent: {
    borderLeftColor: Colors.primary,
  },
  recordTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  recordValue: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
  currentBadge: {
    backgroundColor: Colors.primary,
    paddingVertical: 1,
    paddingHorizontal: 6,
    borderRadius: BorderRadius.sm,
  },
  currentBadgeText: {
    color: Colors.black,
    fontSize: 9,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.2,
  },
  recordMeta: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
  },
  recordNotes: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: 2,
    fontStyle: 'italic',
  },
  recordActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  actionBtn: {
    padding: 4,
  },

  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyText: { color: Colors.textSecondary, fontSize: FontSize.body },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.sm,
  },
  emptyButtonText: {
    color: Colors.black,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },
});
