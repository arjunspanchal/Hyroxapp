import * as Haptics from 'expo-haptics';

/**
 * Centralized haptics utility honoring the user's `haptics_enabled` preference.
 *
 * Pattern: callers can either pass an explicit `enabled` flag, or rely on
 * the module-level `hapticsEnabled` mutable (which a small hook keeps in
 * sync with user_metadata). The module-level path lets non-React code
 * (e.g. a service worker, an utility) also respect the toggle without
 * needing a React tree to read context.
 *
 * Default is "on" — if the user hasn't explicitly disabled, we fire.
 */

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

export function hapticSuccess(): void {
  if (!hapticsEnabled) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function hapticWarning(): void {
  if (!hapticsEnabled) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

export function hapticError(): void {
  if (!hapticsEnabled) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'medium'): void {
  if (!hapticsEnabled) return;
  const map = {
    light: Haptics.ImpactFeedbackStyle.Light,
    medium: Haptics.ImpactFeedbackStyle.Medium,
    heavy: Haptics.ImpactFeedbackStyle.Heavy,
  } as const;
  Haptics.impactAsync(map[style]).catch(() => {});
}
