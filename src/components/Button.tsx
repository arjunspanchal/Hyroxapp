import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { Color, Radius, Space, FontFamily } from '../lib/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'link';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  style,
}: ButtonProps) {
  const buttonStyles: ViewStyle[] = [
    styles.base,
    styles[`${variant}Button` as const],
    styles[`${size}Size` as const],
    disabled ? styles.disabled : undefined,
    style,
  ].filter(Boolean) as ViewStyle[];

  const textStyles: TextStyle[] = [
    styles.text,
    styles[`${variant}Text` as const],
    styles[`${size}Text` as const],
  ];

  const spinnerColor =
    variant === 'primary' || variant === 'danger'
      ? Color.fgOnAccent
      : Color.fgPrimary;

  return (
    <TouchableOpacity
      style={buttonStyles}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
    >
      {loading ? (
        <ActivityIndicator color={spinnerColor} />
      ) : (
        <Text style={textStyles}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },

  // Variants
  primaryButton:   { backgroundColor: Color.accent },
  secondaryButton: { backgroundColor: Color.surface },
  ghostButton:     { backgroundColor: Color.transparent },
  outlineButton:   {
    backgroundColor: Color.transparent,
    borderWidth: 1,
    borderColor: Color.borderStrong,
  },
  dangerButton:    { backgroundColor: Color.danger },
  linkButton:      { backgroundColor: Color.transparent, paddingHorizontal: 0 },

  // Sizes — vertical padding tuned so total height matches Aeros sm/md/lg.
  smSize: { paddingVertical: Space[2],   paddingHorizontal: Space[3] },
  mdSize: { paddingVertical: Space[3],   paddingHorizontal: Space[4] },
  lgSize: { paddingVertical: Space[4],   paddingHorizontal: Space[5] },

  // Text — buttons always use the bold UI face.
  text: {
    fontFamily: FontFamily.uiBold,
    letterSpacing: 0.1,
  },
  primaryText:   { color: Color.fgOnAccent },
  secondaryText: { color: Color.fgPrimary },
  ghostText:     { color: Color.fgPrimary },
  outlineText:   { color: Color.fgPrimary },
  dangerText:    { color: Color.fgOnAccent },
  linkText:      { color: Color.accent, textDecorationLine: 'underline' },

  smText: { fontSize: 13, lineHeight: 18 },
  mdText: { fontSize: 14, lineHeight: 20 },
  lgText: { fontSize: 16, lineHeight: 22 },

  disabled: { opacity: 0.4 },
});
