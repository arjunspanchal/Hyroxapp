import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Color, Radius, Space, Elevation } from '../lib/theme';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  variant?: 'default' | 'elevated' | 'accent' | 'highlight';
}

export function Card({ children, style, variant = 'default' }: CardProps) {
  return (
    <View
      style={[
        styles.card,
        variant === 'elevated' && styles.elevated,
        variant === 'accent' && styles.accent,
        variant === 'highlight' && styles.highlight,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Color.surface,
    borderRadius: Radius.lg,
    padding: Space[4],
    borderWidth: 1,
    borderColor: Color.borderDefault,
  },
  elevated: {
    ...Elevation.md,
  },
  accent: {
    backgroundColor: Color.accentMuted,
    borderColor: Color.accent,
  },
  highlight: {
    backgroundColor: Color.surfaceElevated,
  },
});
