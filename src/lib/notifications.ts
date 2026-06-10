import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * Local-only daily workout reminder.
 *
 * Why local (not push):
 *   - Local notifications don't need APNS, server, or Apple Developer
 *     enrollment. They schedule on-device and fire on-device.
 *   - For v1 with 5 testers and no server-side push pipeline, this is
 *     the cheapest way to get "your workout is at 7am" reminders.
 *   - When we move to real push (server cron + APNS) we swap this
 *     module's implementation, keep the call sites.
 *
 * INVARIANTS:
 *   - One reminder identifier reused (REMINDER_ID) so re-scheduling
 *     replaces the prior. No stacking.
 *   - We don't store anything server-side; everything is on-device.
 *   - Permission is requested on first enable; subsequent calls don't
 *     re-prompt (iOS returns the current grant state).
 */

const REMINDER_ID = 'arcus-daily-workout';
const CHANNEL_ID  = 'arcus-default';

// Configure foreground handler — by default expo-notifications swallows
// notifications when the app is foregrounded. We want a banner.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Request permission to send notifications. Returns true if granted.
 * Safe to call repeatedly — iOS only shows the system prompt once.
 *
 * expo-notifications PermissionResponse uses a `status` enum
 * ('granted' | 'undetermined' | 'denied') rather than a boolean. We
 * treat 'denied' as terminal (don't re-prompt) and the other two as
 * "ask now".
 */
export async function ensureNotificationPermission(): Promise<boolean> {
  // NotificationPermissionsStatus has typing inconsistencies between
  // expo-modules-core and expo-notifications across versions. The
  // runtime shape has `status: 'granted' | 'undetermined' | 'denied'`
  // and an optional `granted` boolean. Cast to read uniformly.
  const existing = (await Notifications.getPermissionsAsync()) as any;
  if (existing.status === 'granted' || existing.granted === true) return true;
  if (existing.status === 'denied') return false;
  const result = (await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: false,
      allowSound: false,
    },
  })) as any;
  return result.status === 'granted' || result.granted === true;
}

/**
 * Cancel any existing daily reminder.
 */
export async function cancelDailyReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  } catch {
    /* no-op — fine if it wasn't scheduled */
  }
}

/**
 * Schedule a daily-repeating local notification at the given hour:minute.
 *
 * Replaces any prior reminder. iOS supports daily-repeating notifications
 * natively via `repeats: true` + day-time trigger; Android uses the same
 * via expo-notifications.
 */
export async function scheduleDailyReminder(hour: number, minute: number): Promise<void> {
  await cancelDailyReminder();
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Workout reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: 'Time to train',
      body: 'Open Arcus to see today\'s workout.',
      sound: undefined,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
    } as any,
  });
}

/**
 * Returns the currently scheduled daily reminder (or null if none).
 * Useful for the Settings screen to show "scheduled for 7:00 AM" etc.
 */
export async function getScheduledReminder(): Promise<{ hour: number; minute: number } | null> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const ours = scheduled.find((n) => n.identifier === REMINDER_ID);
    if (!ours) return null;
    const trigger: any = ours.trigger;
    if (typeof trigger?.hour === 'number' && typeof trigger?.minute === 'number') {
      return { hour: trigger.hour, minute: trigger.minute };
    }
    return null;
  } catch {
    return null;
  }
}
