import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Spacing, FontSize, FontWeight } from '../lib/constants';

interface OnboardingStepProps {
  step: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function OnboardingStep({
  step,
  totalSteps,
  title,
  subtitle,
  children,
}: OnboardingStepProps) {
  return (
    <View style={styles.container}>
      <View style={styles.progressRow}>
        {Array.from({ length: totalSteps }, (_, i) => (
          <View
            key={i}
            style={[
              styles.progressSeg,
              i < step ? styles.progressSegDone : styles.progressSegPending,
            ]}
          />
        ))}
      </View>
      <Text style={styles.stepLabel}>
        {String(step).padStart(2, '0')} / {String(totalSteps).padStart(2, '0')}
      </Text>
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 3,
    marginBottom: Spacing.lg,
  },
  progressSeg: {
    flex: 1,
    height: 2,
    borderRadius: 0,
  },
  progressSegDone: {
    backgroundColor: Colors.text,
  },
  progressSegPending: {
    backgroundColor: Colors.border,
  },
  stepLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    letterSpacing: 3,
    marginBottom: Spacing.sm,
  },
  title: {
    color: Colors.text,
    fontSize: FontSize.title + 4,
    fontWeight: FontWeight.black,
    lineHeight: 36,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  content: {
    flex: 1,
  },
});
