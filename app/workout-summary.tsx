import React, { useMemo, useState } from 'react';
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
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { hapticSuccess, hapticImpact } from '../src/lib/haptics';
import { Button } from '../src/components/Button';
import { api } from '../src/lib/api';
import { useStrava } from '../src/hooks/useStrava';
import { STRAVA_ENABLED } from '../src/lib/features';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
} from '../src/lib/constants';
import type { NewPR } from '../src/types';

// Format a NewPR's value into the human string the celebration card shows.
// Per the PR Library convention: seconds → mm:ss, kg → "Nkg", reps → "N".
function formatPRValue(value: number, unit: NewPR['unit']): string {
  if (unit === 'seconds') {
    const m = Math.floor(value / 60);
    const s = Math.floor(value % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }
  if (unit === 'kg') {
    return `${value % 1 === 0 ? value.toFixed(0) : value.toFixed(1)}kg`;
  }
  return String(value);
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const RPE_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const RPE_LABELS: Record<number, string> = {
  1: 'Very easy',
  3: 'Easy',
  5: 'Moderate',
  7: 'Hard',
  9: 'Very hard',
  10: 'Max effort',
};

function rpeLabel(n: number): string {
  // Use the closest labeled anchor
  const keys = Object.keys(RPE_LABELS).map(Number).sort((a, b) => Math.abs(a - n) - Math.abs(b - n));
  return RPE_LABELS[keys[0]];
}

export default function WorkoutSummaryScreen() {
  const params = useLocalSearchParams<{
    workoutId: string;
    title: string;
    exerciseCount: string;
    durationSeconds: string;
    exerciseLogIds: string;
  }>();

  const workoutId = params.workoutId;
  const title = params.title || 'Workout';
  const exerciseCount = parseInt(params.exerciseCount || '0', 10);
  const durationSeconds = parseInt(params.durationSeconds || '0', 10);

  const exerciseLogIds: string[] = useMemo(() => {
    try {
      return JSON.parse(params.exerciseLogIds || '[]');
    } catch {
      return [];
    }
  }, [params.exerciseLogIds]);

  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  // After /complete returns, if new_prs is non-empty we transition into
  // a celebration phase (input form replaced by celebration cards +
  // Continue button). Empty new_prs → straight to today.
  const [newPrs, setNewPrs] = useState<NewPR[]>([]);
  const [phase, setPhase] = useState<'input' | 'celebrating'>('input');

  // Strava post-out. Only offered when connected. Posts a manual activity
  // (Hyrox is indoor / no GPS) with a short summary in the description.
  const strava = useStrava(STRAVA_ENABLED);
  const [stravaState, setStravaState] = useState<'idle' | 'posting' | 'posted'>('idle');

  const handlePostToStrava = async () => {
    if (stravaState !== 'idle') return;
    setStravaState('posting');
    try {
      await api.post('/api/strava/post-workout', {
        name: `Arcus · ${title}`,
        elapsed_seconds: durationSeconds || 0,
        start_date_local: new Date().toISOString(),
        description: `${title} — ${exerciseCount} exercises logged on Arcus.${
          rpe ? ` RPE ${rpe}.` : ''
        } #hyrox #arcus`,
      });
      hapticSuccess();
      setStravaState('posted');
    } catch (err: any) {
      setStravaState('idle');
      Alert.alert('Could not post to Strava', err.message || 'Please try again.');
    }
  };

  const handleFinish = async () => {
    if (!workoutId || saving) return;
    setSaving(true);
    try {
      const response = await api.post<{ success: boolean; new_prs?: NewPR[] }>(
        `/api/workouts/${workoutId}/complete`,
        {
          perceived_effort: rpe ?? null,
          duration_seconds: durationSeconds || null,
          notes: notes.trim() || null,
          exercise_log_ids: exerciseLogIds,
        }
      );
      const detected = response.new_prs ?? [];
      if (detected.length > 0) {
        // Haptic punctuation for the celebration moment. Wrapper
        // respects the user's haptics_enabled preference.
        hapticSuccess();
        setNewPrs(detected);
        setPhase('celebrating');
        setSaving(false);
        return;
      }
      // Workout done but no new PRs — softer haptic.
      hapticImpact('medium');
      router.replace('/(tabs)/today');
    } catch (err: any) {
      Alert.alert('Could not save', err.message || 'Something went wrong.');
      setSaving(false);
    }
  };

  const handleContinue = () => {
    router.replace('/(tabs)/today');
  };

  const handleDiscard = () => {
    Alert.alert(
      'Leave without saving?',
      'Your logged exercises stay saved, but this workout won\'t be marked complete.',
      [
        { text: 'Keep here', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () => router.replace('/(tabs)/today'),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.topBar}>
        <TouchableOpacity onPress={handleDiscard} style={styles.closeButton}>
          <Ionicons name="close" size={26} color={Colors.text} />
        </TouchableOpacity>
        <View />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Hero */}
          <View style={styles.hero}>
            <View style={styles.heroBadge}>
              <Ionicons name="checkmark-sharp" size={16} color={Colors.black} />
              <Text style={styles.heroBadgeText}>Completed</Text>
            </View>
            <Text style={styles.heroTitle}>{title}</Text>
          </View>

          {/* Stats */}
          <View style={styles.statsRow}>
            <StatBox label="Time" value={formatDuration(durationSeconds)} />
            <StatBox label="Exercises" value={String(exerciseCount)} />
            <StatBox
              label="PBs"
              value={String(newPrs.length)}
              highlight={newPrs.length > 0}
            />
          </View>

          {phase === 'celebrating' ? (
            // Server-detected PRs from /api/workouts/:id/complete. Same
            // visual layout as the previous client-side PB cards but
            // driven off the new_prs response shape.
            <View style={styles.section}>
              <View style={styles.celebrateHeader}>
                <Text style={styles.sectionLabel}>New personal bests</Text>
                <TouchableOpacity
                  onPress={async () => {
                    const lines = newPrs.map((pr) =>
                      pr.previous_value !== null
                        ? `🏆 ${pr.display_name}: ${formatPRValue(pr.value, pr.unit)} (was ${formatPRValue(pr.previous_value, pr.unit)})`
                        : `🏆 ${pr.display_name}: ${formatPRValue(pr.value, pr.unit)} (first record)`
                    );
                    const message = `Just hit ${newPrs.length === 1 ? 'a new PR' : `${newPrs.length} new PRs`} on Arcus:\n\n${lines.join('\n')}\n\n#hyrox #training`;
                    try {
                      await Share.share({ message });
                    } catch {
                      /* user cancelled — no-op */
                    }
                  }}
                  style={styles.shareBtn}
                  activeOpacity={0.85}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="share-outline" size={16} color={Colors.primary} />
                  <Text style={styles.shareBtnText}>Share</Text>
                </TouchableOpacity>
              </View>
              {newPrs.map((pr) => (
                <View key={pr.definition_slug} style={styles.pbCard}>
                  <Ionicons name="trophy" size={20} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pbName}>{pr.display_name}</Text>
                    <Text style={styles.pbDelta}>
                      {pr.previous_value !== null
                        ? `${formatPRValue(pr.previous_value, pr.unit)} → `
                        : 'First record · '}
                      <Text style={styles.pbDeltaNew}>
                        {formatPRValue(pr.value, pr.unit)}
                      </Text>
                    </Text>
                  </View>
                  <Text style={styles.pbMetric}>{pr.unit}</Text>
                </View>
              ))}
            </View>
          ) : (
            <>
              {/* RPE */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>How hard was it?</Text>
                <View style={styles.rpeRow}>
                  {RPE_SCALE.map((n) => {
                    const selected = rpe === n;
                    return (
                      <TouchableOpacity
                        key={n}
                        style={[styles.rpePill, selected && styles.rpePillActive]}
                        onPress={() => setRpe(n)}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.rpeNum, selected && styles.rpeNumActive]}>{n}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {rpe !== null && (
                  <Text style={styles.rpeLabel}>RPE {rpe} · {rpeLabel(rpe)}</Text>
                )}
              </View>

              {/* Notes */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Session notes</Text>
                <TextInput
                  style={styles.notesInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="How did the session feel? Anything to remember?"
                  placeholderTextColor={Colors.textMuted}
                  multiline
                />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.footer}>
        {STRAVA_ENABLED && strava.status.connected && durationSeconds > 0 && (
          <TouchableOpacity
            onPress={handlePostToStrava}
            disabled={stravaState !== 'idle'}
            style={[styles.stravaPost, stravaState === 'posted' && styles.stravaPosted]}
            activeOpacity={0.85}
          >
            <Ionicons
              name={stravaState === 'posted' ? 'checkmark-circle' : 'share-outline'}
              size={18}
              color={stravaState === 'posted' ? Colors.success : Colors.primary}
            />
            <Text
              style={[styles.stravaPostText, stravaState === 'posted' && styles.stravaPostedText]}
            >
              {stravaState === 'posting'
                ? 'Posting…'
                : stravaState === 'posted'
                ? 'Posted to Strava'
                : 'Post to Strava'}
            </Text>
          </TouchableOpacity>
        )}
        <Button
          title={phase === 'celebrating' ? 'Continue' : 'Save & finish'}
          onPress={phase === 'celebrating' ? handleContinue : handleFinish}
          loading={saving}
          size="lg"
          style={{ width: '100%' }}
        />
      </View>
    </SafeAreaView>
  );
}

function StatBox({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <View style={[styles.statBox, highlight && styles.statBoxHighlight]}>
      <Text style={[styles.statValue, highlight && styles.statValueHighlight]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },

  scroll: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },

  hero: {
    alignItems: 'flex-start',
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingVertical: 4,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: BorderRadius.full,
    marginBottom: Spacing.sm,
  },
  heroBadgeText: {
    color: Colors.black,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
  },
  heroTitle: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.3,
    lineHeight: 36,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  statBox: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
  },
  statBoxHighlight: {
    backgroundColor: Colors.surfaceTint,
  },
  statValue: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
  statValueHighlight: {
    color: Colors.primary,
  },
  statLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 4,
  },

  section: {
    marginBottom: Spacing.lg,
  },
  sectionLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.medium,
    marginBottom: Spacing.sm,
  },

  // PBs
  celebrateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: Spacing.sm,
  },
  shareBtnText: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  pbCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  pbName: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },
  pbDelta: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    marginTop: 2,
  },
  pbDeltaNew: {
    color: Colors.primary,
    fontWeight: FontWeight.semibold,
  },
  pbMetric: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    textTransform: 'capitalize',
  },

  // RPE
  rpeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  rpePill: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rpePillActive: {
    backgroundColor: Colors.primary,
  },
  rpeNum: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },
  rpeNumActive: {
    color: Colors.black,
  },
  rpeLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    marginTop: Spacing.sm,
  },

  notesInput: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    color: Colors.text,
    fontSize: FontSize.body,
    minHeight: 96,
    textAlignVertical: 'top',
  },

  footer: {
    padding: Spacing.lg,
    paddingTop: Spacing.md,
    backgroundColor: Colors.background,
  },
  stravaPost: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  stravaPosted: {
    borderColor: Colors.success,
  },
  stravaPostText: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },
  stravaPostedText: {
    color: Colors.success,
  },
});
