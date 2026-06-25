import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight } from '../src/lib/constants';
import { Button } from '../src/components/Button';

/**
 * Deep-link landing for the Strava OAuth return
 * (arcus://strava-callback?status=connected|error). The server has already
 * exchanged the code and stored tokens by the time we get here; this screen
 * just reports the result and sends the user back to Settings, where the
 * connection status re-fetches on mount.
 */
export default function StravaCallbackScreen() {
  const { status, reason } = useLocalSearchParams<{ status?: string; reason?: string }>();
  const ok = status === 'connected';

  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => router.replace('/settings-general'), 1400);
    return () => clearTimeout(t);
  }, [ok]);

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.center}>
        {ok ? (
          <>
            <Ionicons name="checkmark-circle" size={64} color={Colors.success} />
            <Text style={styles.title}>Strava connected</Text>
            <Text style={styles.sub}>Your runs will sync and you can post sessions to Strava.</Text>
            <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.lg }} />
          </>
        ) : (
          <>
            <Ionicons name="alert-circle" size={64} color={Colors.error} />
            <Text style={styles.title}>Couldn't connect</Text>
            <Text style={styles.sub}>{reason ? `Reason: ${reason}` : 'Please try again from Settings.'}</Text>
            <Button
              title="Back to Settings"
              onPress={() => router.replace('/settings-general')}
              style={{ marginTop: Spacing.xl }}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  title: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.black,
    marginTop: Spacing.md,
  },
  sub: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: Spacing.sm,
    lineHeight: 20,
  },
});
