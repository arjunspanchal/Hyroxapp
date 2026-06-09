import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';
import { SparkLine } from './SparkLine';
import type { PRDefinitionOverview } from '../types';

interface Props {
  definition: PRDefinitionOverview;
  onPress: () => void;
}

/** Format a PR value for display by unit. */
export function formatPRValue(value: number, unit: 'seconds' | 'kg' | 'reps'): string {
  if (unit === 'seconds') {
    const m = Math.floor(value / 60);
    const s = Math.floor(value % 60);
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const rm = m % 60;
      return `${h}:${rm.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m}:${s.toString().padStart(2, '0')}`;
  }
  if (unit === 'kg') {
    return `${value % 1 === 0 ? value.toFixed(0) : value.toFixed(1)} kg`;
  }
  return `${value}`;
}

/** Format an ISO date as a compact human label ("Today", "Yesterday", or "23 Apr"). */
export function formatPRDate(iso: string): string {
  try {
    const d = new Date(iso + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);
    if (target.getTime() === today.getTime()) return 'Today';
    if (target.getTime() === yesterday.getTime()) return 'Yesterday';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

/**
 * Single PR row inside the category detail screen. Shows:
 *   - Display name + achieved date
 *   - Current value (formatted by unit)
 *   - Inline sparkline if ≥2 records, else nothing
 *   - "No records" + faint inline "+" hint if no current record
 */
export function PRRow({ definition, onPress }: Props) {
  const hasRecords = !!definition.current;
  const sparkValues = definition.recent.map((r) => r.value);

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={styles.row}>
      <View style={styles.leftCol}>
        <Text style={styles.name} numberOfLines={1}>
          {definition.display_name}
        </Text>
        <Text style={styles.subtitle}>
          {hasRecords
            ? `${formatPRDate(definition.current!.achieved_on)} · ${definition.history_count} ${
                definition.history_count === 1 ? 'record' : 'records'
              }`
            : 'No records yet'}
        </Text>
      </View>

      {hasRecords && sparkValues.length >= 2 ? (
        <View style={styles.sparkWrap}>
          <SparkLine
            values={sparkValues}
            width={56}
            height={22}
            betterWhen={definition.better_when}
          />
        </View>
      ) : null}

      <View style={styles.rightCol}>
        {hasRecords ? (
          <Text style={styles.value}>
            {formatPRValue(definition.current!.value, definition.unit)}
          </Text>
        ) : (
          <View style={styles.addHint}>
            <Ionicons name="add" size={16} color={Colors.primary} />
            <Text style={styles.addHintText}>Add</Text>
          </View>
        )}
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    marginBottom: 4,
  },
  leftCol: { flex: 1, marginRight: Spacing.sm },
  sparkWrap: { marginHorizontal: Spacing.xs },
  rightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minWidth: 64,
    justifyContent: 'flex-end',
  },
  name: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
  },
  value: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  addHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  addHintText: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});
