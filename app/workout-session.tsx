import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Vibration,
  BackHandler,
  PanResponder,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/Button';
import {
  useWorkoutSession,
  type CardState,
  type SetInput,
} from '../src/hooks/useWorkoutSession';
import { useProfile } from '../src/hooks/useProfile';
import { api } from '../src/lib/api';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
} from '../src/lib/constants';
import type { Exercise, ExerciseLog } from '../src/types';
import { annotateWorkout } from '../src/lib/annotations/annotateWorkout';
import { substituteForStation } from '../src/lib/annotations/equipmentSwap';
import { guideForExercise } from '../src/lib/exerciseGuides';
import { useKeepAwake } from 'expo-keep-awake';
import { useUnits } from '../src/hooks/useUnits';
import { useUserPreferences } from '../src/hooks/useUserPreferences';
import { formatDistance, type UnitsPreference } from '../src/lib/units';

// ───────── helpers ─────────

function formatSeconds(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '—';
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}

/** Parse Runna-mode duration input. Accepts "MM:SS" or just minutes. */
function parseRunnaDuration(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.includes(':')) {
    const [m, s] = trimmed.split(':').map((p) => parseInt(p.trim(), 10));
    if (!Number.isFinite(m) || !Number.isFinite(s)) return null;
    return m * 60 + s;
  }
  const m = parseInt(trimmed, 10);
  if (!Number.isFinite(m)) return null;
  return m * 60;
}

function parseMinSec(input: string): number | null {
  if (!input) return null;
  const parts = input.split(':');
  if (parts.length === 1) {
    const n = parseInt(parts[0], 10);
    return isNaN(n) ? null : n;
  }
  if (parts.length !== 2) return null;
  const m = parseInt(parts[0], 10);
  const s = parseInt(parts[1], 10);
  if (isNaN(m) || isNaN(s)) return null;
  return m * 60 + s;
}

function getExerciseInputMode(ex: Exercise): 'strength' | 'cardio' | 'freeform' {
  // Reps-based work logs per-set reps/weight — wall balls, lifts, burpees,
  // pull-ups. This MUST be checked before station, because stationed reps
  // exercises (Wall Balls) were previously mis-routed to the Time/Distance
  // cardio input.
  if ((ex.reps ?? 0) > 0) return 'strength';
  // Distance / time work uses the stopwatch + distance — runs, sleds,
  // farmers carry, row, ski erg, and timed holds (plank).
  if ((ex.distance_meters ?? 0) > 0 || (ex.duration_seconds ?? 0) > 0) return 'cardio';
  return 'freeform';
}

function liveElapsedSeconds(card: CardState): number {
  if (card.cardioRunning && card.cardioStartedAt != null) {
    return card.cardioElapsed + Math.floor((Date.now() - card.cardioStartedAt) / 1000);
  }
  return card.cardioElapsed;
}

// exercise_logs has only a `notes` column, so the per-exercise effort (RPE)
// is folded into the note string: "RPE 7/10 · felt strong".
function composeNote(card: CardState): string {
  const parts: string[] = [];
  if (card.rpe) parts.push(`RPE ${card.rpe}/10`);
  if (card.notes.trim()) parts.push(card.notes.trim());
  return parts.join(' · ');
}

// Effort (RPE 1–10) → human label, matching the summary screen's anchors.
function effortLabel(n: number): string {
  if (n <= 2) return 'Very easy';
  if (n <= 4) return 'Easy';
  if (n <= 6) return 'Moderate';
  if (n <= 8) return 'Hard';
  if (n === 9) return 'Very hard';
  return 'Max effort';
}
function effortColor(n: number): string {
  if (n <= 4) return Colors.success;
  if (n <= 6) return Colors.recoveryYellow;
  return Colors.error;
}

// Representative icon per movement — a lightweight visual identifier now, and
// the anchor for the animated form demos we'll generate per exercise later.
function iconForExercise(ex: Exercise): keyof typeof Ionicons.glyphMap {
  const s = (ex.station || '').toLowerCase();
  const n = (ex.name || '').toLowerCase();
  if (s.includes('ski')) return 'snow-outline';
  if (s.includes('row')) return 'boat-outline';
  if (s.includes('sled')) return 'albums-outline';
  if (s.includes('wall')) return 'basketball-outline';
  if (s.includes('farmer')) return 'barbell-outline';
  if (s.includes('sandbag')) return 'cube-outline';
  if (s.includes('burpee')) return 'flash-outline';
  if (/run|jog|tempo|interval|repeat|sprint/.test(n)) return 'walk-outline';
  if (/squat|deadlift|press|lunge|pull|bench|swing|curl/.test(n)) return 'barbell-outline';
  if (/plank|hold/.test(n)) return 'time-outline';
  return 'fitness-outline';
}

// ───────── main screen ─────────

export default function WorkoutSessionScreen() {
  const params = useLocalSearchParams<{ workoutId: string }>();
  const workoutId = params.workoutId || null;
  const {
    workout,
    loading,
    error,
    exerciseLogIds,
    cardStates,
    setCardState,
    setLogIdsForExercise,
    clearDraft,
    loggedExerciseIds,
    markExerciseLogged,
    totalExercises,
    loggedCount,
    allLogged,
  } = useWorkoutSession(workoutId);

  const { profile } = useProfile();
  const { units } = useUnits();
  const { prefs } = useUserPreferences();
  const annotatedWorkout = useMemo(
    () => (workout ? annotateWorkout(workout, profile, units) : null),
    [workout?.id, profile?.user_id, profile?.updated_at, units, workout]
  );

  const startedAtRef = useRef<number>(Date.now());
  // Runna-mode local state. Only used when prefs.uses_runna AND workout.type='run'.
  const [runnaDuration, setRunnaDuration] = useState<string>('');
  const [runnaNotes, setRunnaNotes] = useState<string>('');
  // PR detection moved server-side: see /api/workouts/:id/complete which
  // returns new_prs in the response. workout-summary owns the celebration.
  const [savingId, setSavingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cardioModalFor, setCardioModalFor] = useState<string | null>(null);
  // Per-session equipment override: "I don't have this station today".
  // Session-local (not persisted) — the permanent profile is the source of
  // truth for "I never have it". 'skip' drops the station for today; 'swap'
  // shows the build-equivalent substitute to log against instead.
  const [equipmentOverrides, setEquipmentOverrides] = useState<
    Record<string, 'skip' | 'swap'>
  >({});
  const setOverride = (exerciseId: string, mode: 'skip' | 'swap' | null) =>
    setEquipmentOverrides((prev) => {
      const next = { ...prev };
      if (mode === null) delete next[exerciseId];
      else next[exerciseId] = mode;
      return next;
    });

  // Auto-expand the first unlogged exercise ONCE on load. Guard with a ref so
  // it never re-fires — otherwise collapsing the first card sets expandedId to
  // null, which used to immediately re-expand it (you couldn't close it).
  const didAutoExpand = useRef(false);
  useEffect(() => {
    if (didAutoExpand.current || !annotatedWorkout) return;
    const first = annotatedWorkout.exercises.find((e) => !loggedExerciseIds.has(e.id));
    if (first) {
      setExpandedId(first.id);
      didAutoExpand.current = true;
    }
  }, [annotatedWorkout, loggedExerciseIds]);

  // ── per-card save handler. One atomic batch per exercise with
  //    replace-on-resave semantics (Update can't duplicate rows), a loud
  //    failure alert (the old path console.warn'd and looked saved), and
  //    logged-state only on FULL success — a partial save never fakes a ✓.
  const saveExercise = async (exercise: Exercise, card: CardState) => {
    if (!workout || savingId) return;
    const mode = getExerciseInputMode(exercise);

    // Build the rows to persist.
    const rows: any[] = [];
    if (mode === 'strength') {
      card.setInputs.forEach((s, i) => {
        const reps = s.reps ? parseInt(s.reps, 10) : NaN;
        const weight = s.weight?.trim();
        if (!weight && isNaN(reps)) return;
        const row: any = { set_number: i + 1 };
        if (!isNaN(reps)) row.actual_reps = reps;
        if (weight) row.actual_weight = weight;
        rows.push(row);
      });
      if (rows.length > 0 && composeNote(card)) rows[rows.length - 1].notes = composeNote(card);
    } else if (mode === 'cardio') {
      // Prefer the live stopwatch elapsed; fall back to typed duration.
      const row: any = { set_number: 1 };
      const elapsed = liveElapsedSeconds(card);
      if (elapsed > 0) {
        row.actual_duration_seconds = elapsed;
      } else if (card.actualDuration) {
        const secs = parseMinSec(card.actualDuration);
        if (secs !== null) row.actual_duration_seconds = secs;
      }
      if (card.actualDistance) {
        const dist = parseInt(card.actualDistance, 10);
        if (!isNaN(dist)) row.actual_distance_meters = dist;
      }
      if (card.actualLoad.trim()) row.actual_weight = `${card.actualLoad.trim()} kg`;
      if (composeNote(card)) row.notes = composeNote(card);
      if (Object.keys(row).length > 1) rows.push(row);
    } else {
      const note = composeNote(card);
      if (note) rows.push({ set_number: 1, notes: note });
    }

    if (rows.length === 0) {
      Alert.alert('Nothing to save', 'Enter at least one value — or rate the effort — before saving.');
      return;
    }

    setSavingId(exercise.id);
    try {
      let ids: string[] = [];
      try {
        const r = await api.post<{ exercise_logs: ExerciseLog[] }>(
          `/api/workouts/${workout.id}/exercise-logs/batch`,
          { exercise_id: exercise.id, replace: true, logs: rows }
        );
        ids = (r.exercise_logs ?? []).map((l) => l.id);
      } catch (batchErr: any) {
        // Transitional fallback: a server that predates the batch route
        // 404s — save per-row like before (no replace semantics, but the
        // athlete's data still lands).
        if (/not found/i.test(String(batchErr?.message))) {
          for (const row of rows) {
            const r = await api.post<{ exercise_log: ExerciseLog }>(
              `/api/workouts/${workout.id}/exercise-logs`,
              { exercise_id: exercise.id, ...row }
            );
            ids.push(r.exercise_log.id);
          }
        } else {
          throw batchErr;
        }
      }

      setLogIdsForExercise(exercise.id, ids);
      setCardState(exercise.id, (s) => ({ ...s, loggedAt: new Date().toISOString() }));
      markExerciseLogged(exercise.id);
      Vibration.vibrate(30);
      // Auto-collapse and advance focus to next unlogged exercise
      const nextUnlogged = annotatedWorkout?.exercises.find(
        (e) => e.id !== exercise.id && !loggedExerciseIds.has(e.id)
      );
      setExpandedId(nextUnlogged ? nextUnlogged.id : null);
    } catch (err: any) {
      // Loud + honest: nothing was marked logged, inputs are kept (and
      // drafted locally), retry is one tap.
      Alert.alert(
        'Not saved',
        `${exercise.name} could not be saved — ${err?.message || 'connection problem'}.\n\nYour entries are kept on this phone. Tap Save to retry.`
      );
    } finally {
      setSavingId(null);
    }
  };

  // ── save-and-finish: navigate to summary, with confirm if partial.
  const finishAndNavigate = () => {
    if (!workout) return;
    clearDraft(); // deliberate exit — the local safety copy is no longer needed
    const durationSeconds = Math.round((Date.now() - startedAtRef.current) / 1000);
    router.replace({
      pathname: '/workout-summary',
      params: {
        workoutId: workout.id,
        title: workout.title,
        exerciseCount: String(totalExercises),
        durationSeconds: String(durationSeconds),
        exerciseLogIds: JSON.stringify(exerciseLogIds),
      },
    });
  };

  const handleSaveAndFinish = () => {
    const remaining = totalExercises - loggedCount;
    if (remaining <= 0) {
      finishAndNavigate();
      return;
    }
    Alert.alert(
      `You have ${remaining} unlogged exercise${remaining === 1 ? '' : 's'}. Finish anyway?`,
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Finish', style: 'destructive', onPress: finishAndNavigate },
      ]
    );
  };

  const handleQuit = () => {
    Alert.alert(
      'Quit workout?',
      "Logged exercises are saved, but this session won't be marked complete.",
      [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Quit', style: 'destructive', onPress: () => router.replace('/(tabs)/today') },
      ]
    );
  };

  // Skip the entire workout (PR 8 plan-edit affordance). Calls the same
  // /api/workouts/:id/status route the today screen uses.
  const handleSkip = () => {
    if (!workout) return;
    Alert.alert(
      'Skip this workout?',
      "We'll mark it as skipped — no log recorded. You can undo from the Today screen until the day passes.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Skip',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post(`/api/workouts/${workout.id}/status`, { status: 'skipped' });
              router.replace('/(tabs)/today');
            } catch (e: any) {
              Alert.alert('Could not skip', e?.message ?? 'Try again later.');
            }
          },
        },
      ]
    );
  };

  // ── render states
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </SafeAreaView>
    );
  }
  if (error || !annotatedWorkout) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={48} color={Colors.error} />
          <Text style={styles.errorText}>{error || 'Workout not found'}</Text>
          <Button title="Back" onPress={() => router.back()} variant="ghost" />
        </View>
      </SafeAreaView>
    );
  }

  // ── Runna mode early-return ────────────────────────────────────────────
  // When the user has opted into managing runs externally (Runna /
  // Strava / Garmin) AND today's workout is a pure run, we skip the
  // per-exercise log-as-you-go UI. They handle pacing + intervals in
  // their run app; here they just confirm the run happened so the
  // Hyrox plan progression stays accurate.
  if (prefs.uses_runna && annotatedWorkout.type === 'run') {
    const trackerName =
      prefs.external_run_tracker === 'strava'
        ? 'Strava'
        : prefs.external_run_tracker === 'garmin'
          ? 'Garmin'
          : prefs.external_run_tracker === 'other'
            ? 'your run app'
            : 'Runna';
    const handleRunnaComplete = () => {
      clearDraft();
      const durationSeconds = parseRunnaDuration(runnaDuration);
      const elapsed = Math.round((Date.now() - startedAtRef.current) / 1000);
      router.replace({
        pathname: '/workout-summary',
        params: {
          workoutId: workout!.id,
          title: workout!.title,
          exerciseCount: '0',
          durationSeconds: String(durationSeconds ?? elapsed),
          exerciseLogIds: JSON.stringify([]),
        },
      });
    };
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.topIcon} hitSlop={12}>
            <Ionicons name="close" size={24} color={Colors.text} />
          </TouchableOpacity>
          <View style={styles.topCenter}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {annotatedWorkout.title}
            </Text>
            <Text style={styles.topProgress}>via {trackerName}</Text>
          </View>
          <View style={styles.topIcon} />
        </View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={runnaStyles.scroll} keyboardShouldPersistTaps="handled">
            <View style={runnaStyles.hero}>
              <View style={runnaStyles.heroIconWrap}>
                <Ionicons name="walk" size={32} color={Colors.primary} />
              </View>
              <Text style={runnaStyles.heroTitle}>Track this run in {trackerName}</Text>
              <Text style={runnaStyles.heroSub}>
                Run the prescribed workout in your run app. When you finish, come back here and mark it done so your Hyrox plan progression stays accurate.
              </Text>
            </View>

            {/* Today's run summary — pulled from the plan's exercises */}
            <View style={runnaStyles.summaryCard}>
              <Text style={runnaStyles.summaryLabel}>Today's prescription</Text>
              {annotatedWorkout.exercises.map((ex, i) => (
                <View key={ex.id} style={runnaStyles.summaryRow}>
                  <Text style={runnaStyles.summaryRowIdx}>{i + 1}.</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={runnaStyles.summaryRowText}>
                      {ex.name}
                      {ex.distance_meters ? ` · ${formatDistance(ex.distance_meters, units)}` : ''}
                      {ex.sets && ex.sets > 1 ? ` × ${ex.sets}` : ''}
                      {ex.duration_seconds ? ` · ${Math.round(ex.duration_seconds / 60)} min` : ''}
                    </Text>
                    {(ex as any).annotation?.paceTarget && (
                      <Text style={runnaStyles.summaryRowPace}>
                        {(ex as any).annotation.paceTarget.zoneLabel} · {(ex as any).annotation.paceTarget.rangeText}
                        {(ex as any).annotation.paceTarget.repText
                          ? `  (per rep ${(ex as any).annotation.paceTarget.repText})`
                          : ''}
                      </Text>
                    )}
                  </View>
                </View>
              ))}
              {annotatedWorkout.exercises.length === 0 && (
                <Text style={runnaStyles.summaryEmpty}>(No prescription details available)</Text>
              )}
            </View>

            <View style={runnaStyles.section}>
              <Text style={runnaStyles.label}>Total run time (optional)</Text>
              <TextInput
                style={runnaStyles.input}
                value={runnaDuration}
                onChangeText={setRunnaDuration}
                placeholder="mm:ss (e.g. 32:00)"
                placeholderTextColor={Colors.textMuted}
                keyboardType="numbers-and-punctuation"
              />
            </View>

            <View style={runnaStyles.section}>
              <Text style={runnaStyles.label}>Notes (optional)</Text>
              <TextInput
                style={[runnaStyles.input, runnaStyles.notes]}
                value={runnaNotes}
                onChangeText={setRunnaNotes}
                placeholder="How did it feel?"
                placeholderTextColor={Colors.textMuted}
                multiline
              />
            </View>
          </ScrollView>
          <View style={runnaStyles.footer}>
            <Button title="Mark run complete" onPress={handleRunnaComplete} size="lg" style={{ width: '100%' }} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Top bar: title, progress, quit */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={handleQuit} style={styles.topIcon} hitSlop={12}>
          <Ionicons name="close" size={24} color={Colors.text} />
        </TouchableOpacity>
        <View style={styles.topCenter}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {annotatedWorkout.title}
          </Text>
          <Text style={styles.topProgress}>
            {loggedCount} / {totalExercises} logged
          </Text>
        </View>
        <TouchableOpacity onPress={handleSkip} style={styles.topIcon} hitSlop={12}>
          <Text style={styles.topSkip}>Skip</Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {annotatedWorkout.exercises.map((exercise, idx) => (
            <ExerciseLogCard
              key={exercise.id}
              index={idx}
              exercise={exercise}
              annotation={(exercise as any).annotation}
              card={cardStates[exercise.id] ?? cardStates[exercise.id]}
              isLogged={loggedExerciseIds.has(exercise.id)}
              isExpanded={expandedId === exercise.id}
              isSaving={savingId === exercise.id}
              units={units}
              override={equipmentOverrides[exercise.id]}
              substitute={substituteForStation(exercise.station)}
              onSetOverride={(mode) => {
                setOverride(exercise.id, mode);
                if (mode === 'skip') setExpandedId((prev) => (prev === exercise.id ? null : prev));
              }}
              onToggle={() =>
                setExpandedId((prev) => (prev === exercise.id ? null : exercise.id))
              }
              onChangeCard={(updater) => setCardState(exercise.id, updater)}
              onSave={() => saveExercise(exercise, cardStates[exercise.id])}
              onOpenCardio={() => setCardioModalFor(exercise.id)}
            />
          ))}

          <View style={styles.finishWrap}>
            <Button
              title={allLogged ? 'Save and finish' : `Save and finish (${loggedCount} of ${totalExercises})`}
              onPress={handleSaveAndFinish}
              size="lg"
            />
            <Text style={styles.finishHint}>
              {allLogged
                ? 'All exercises logged. Tap to record this session.'
                : "It's OK to skip — only logged exercises will be recorded."}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {cardioModalFor && cardStates[cardioModalFor] && (
        <CardioTimerModal
          visible={true}
          exercise={annotatedWorkout.exercises.find((e) => e.id === cardioModalFor)!}
          paceTarget={
            (annotatedWorkout.exercises.find((e) => e.id === cardioModalFor) as any)?.annotation
              ?.paceTarget ?? null
          }
          card={cardStates[cardioModalFor]}
          onChange={(updater) => setCardState(cardioModalFor, updater)}
          onClose={(elapsedSecs) => {
            // Stop the timer, persist elapsed into actualDuration as MM:SS
            // for display in the input field.
            setCardState(cardioModalFor, (s) => ({
              ...s,
              cardioRunning: false,
              cardioStartedAt: null,
              cardioElapsed: elapsedSecs,
              actualDuration: formatSeconds(elapsedSecs),
            }));
            setCardioModalFor(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}

// ───────── ExerciseLogCard ─────────

function ExerciseLogCard(props: {
  index: number;
  exercise: Exercise;
  annotation?: {
    swap?: { altName: string; note: string };
    paceTarget?: { zoneLabel: string; rangeText: string; repText?: string; cue: string };
  };
  card: CardState | undefined;
  isLogged: boolean;
  isExpanded: boolean;
  isSaving: boolean;
  units: UnitsPreference;
  override?: 'skip' | 'swap';
  substitute?: { altName: string; note: string } | null;
  onSetOverride: (mode: 'skip' | 'swap' | null) => void;
  onToggle: () => void;
  onChangeCard: (updater: (s: CardState) => CardState) => void;
  onSave: () => void;
  onOpenCardio: () => void;
}) {
  const { exercise, annotation, card, isLogged, isExpanded, isSaving, units, override, substitute } =
    props;
  const [guideOpen, setGuideOpen] = useState(false);
  if (!card) return null;
  const mode = getExerciseInputMode(exercise);
  const canOverride = !!exercise.station && !!substitute;

  // Skipped-today: collapse to a compact muted row with an undo.
  if (override === 'skip') {
    return (
      <View style={[styles.card, styles.cardSkipped]}>
        <View style={styles.cardHeader}>
          <View style={[styles.cardIndex, styles.cardIndexSkipped]}>
            <Ionicons name="remove" size={16} color={Colors.textMuted} />
          </View>
          <View style={styles.cardHeaderText}>
            <Text style={styles.cardNameSkipped}>{exercise.name}</Text>
            <Text style={styles.cardSkippedLabel}>Skipped today — no {exercise.station} here</Text>
          </View>
          <TouchableOpacity onPress={() => props.onSetOverride(null)} hitSlop={10}>
            <Text style={styles.eqUndo}>Undo</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Prescribed details (always visible)
  const prescribedBits: string[] = [];
  const presetSets = exercise.sets ?? 0;
  if (exercise.distance_meters && !exercise.reps) {
    // Distance work (run intervals, carries): "6 × 800m", or "100m" for a
    // single effort — avoids the wrong-sounding "6 sets · 800m" / "1 sets".
    const dist = formatDistance(exercise.distance_meters, units);
    prescribedBits.push(presetSets > 1 ? `${presetSets} × ${dist}` : dist);
  } else {
    if (presetSets > 1) prescribedBits.push(`${presetSets} sets`);
    if (exercise.reps) prescribedBits.push(`${exercise.reps} reps`);
    if (exercise.distance_meters) prescribedBits.push(formatDistance(exercise.distance_meters, units));
  }
  if (exercise.weight) prescribedBits.push(exercise.weight);
  if (exercise.duration_seconds) prescribedBits.push(formatSeconds(exercise.duration_seconds));

  return (
    <View style={[styles.card, isLogged && styles.cardLogged]}>
      <TouchableOpacity onPress={props.onToggle} activeOpacity={0.85}>
        <View style={styles.cardHeader}>
          <View style={[styles.cardIndex, isLogged && styles.cardIndexLogged]}>
            {isLogged ? (
              <Ionicons name="checkmark" size={16} color={Colors.black} />
            ) : (
              <Text style={styles.cardIndexText}>{props.index + 1}</Text>
            )}
          </View>
          <View style={styles.cardHeaderText}>
            <Text style={styles.cardName}>{exercise.name}</Text>
            {exercise.station && <Text style={styles.cardStation}>{exercise.station}</Text>}
            <Text style={styles.cardPrescribed}>{prescribedBits.join('  ·  ')}</Text>
            {annotation?.paceTarget && (
              <Text style={styles.cardPace}>
                {annotation.paceTarget.zoneLabel}
                <Text style={styles.cardPaceRange}>  ·  {annotation.paceTarget.rangeText}</Text>
                {annotation.paceTarget.repText ? (
                  <Text style={styles.cardPaceRange}>{`   per rep ${annotation.paceTarget.repText}`}</Text>
                ) : null}
              </Text>
            )}
            {annotation?.swap && !override && (
              <Text style={styles.cardSwap}>
                Swap: {exercise.station} → {annotation.swap.altName}
              </Text>
            )}
            {override === 'swap' && substitute && (
              <View style={styles.eqSwapBox}>
                <Text style={styles.eqSwapTitle}>Substitute · {substitute.altName}</Text>
                <Text style={styles.eqSwapNote}>{substitute.note}</Text>
                <TouchableOpacity onPress={() => props.onSetOverride(null)} hitSlop={8}>
                  <Text style={styles.eqUndo}>Use {exercise.station} instead</Text>
                </TouchableOpacity>
              </View>
            )}
            {canOverride && !override && (
              <View style={styles.eqPromptRow}>
                <Text style={styles.eqPrompt}>No {exercise.station} here?</Text>
                <TouchableOpacity onPress={() => props.onSetOverride('swap')} hitSlop={8}>
                  <Text style={styles.eqPromptAction}>Substitute</Text>
                </TouchableOpacity>
                <Text style={styles.eqPromptDot}>·</Text>
                <TouchableOpacity onPress={() => props.onSetOverride('skip')} hitSlop={8}>
                  <Text style={styles.eqPromptAction}>Skip today</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
          <Ionicons
            name={isExpanded ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={Colors.textMuted}
          />
        </View>
      </TouchableOpacity>

      {isExpanded && (
        <View style={styles.cardBody}>
          {/* Form demo slot — opens text form-guide now; video drops in later */}
          <TouchableOpacity
            style={styles.demoRow}
            activeOpacity={0.85}
            onPress={() => setGuideOpen(true)}
          >
            <View style={styles.demoIconTile}>
              <Ionicons name={iconForExercise(exercise)} size={24} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.demoTitle}>How to: {exercise.station || exercise.name}</Text>
              <Text style={styles.demoSub}>
                {guideForExercise(exercise) ? 'Form cues + demo' : 'Demo coming soon'}
              </Text>
            </View>
            <Ionicons name="information-circle-outline" size={26} color={Colors.textMuted} />
          </TouchableOpacity>
          <FormGuideModal visible={guideOpen} exercise={exercise} onClose={() => setGuideOpen(false)} />

          {annotation?.swap && <Text style={styles.cardSwapNote}>{annotation.swap.note}</Text>}
          {annotation?.paceTarget && <Text style={styles.cardPaceCue}>{annotation.paceTarget.cue}</Text>}

          {mode === 'strength' && (
            <StrengthInputs
              setInputs={card.setInputs}
              targetReps={exercise.reps}
              targetWeight={exercise.weight}
              onChange={(next) => props.onChangeCard((s) => ({ ...s, setInputs: next }))}
            />
          )}

          {mode === 'cardio' && (
            <CardioInputs
              card={card}
              loaded={!!exercise.station && !!exercise.weight}
              onChangeDuration={(v) =>
                props.onChangeCard((s) => ({ ...s, actualDuration: v }))
              }
              onChangeDistance={(v) =>
                props.onChangeCard((s) => ({ ...s, actualDistance: v }))
              }
              onChangeLoad={(v) => props.onChangeCard((s) => ({ ...s, actualLoad: v }))}
              onOpenTimer={props.onOpenCardio}
            />
          )}

          {/* Effort — a tap-scale, not freetext, so it's quick mid-session */}
          <EffortSelector
            value={card.rpe}
            onChange={(n) => props.onChangeCard((s) => ({ ...s, rpe: n }))}
          />

          {/* Optional free note, secondary to the effort scale */}
          <TextInput
            value={card.notes}
            onChangeText={(t) => props.onChangeCard((s) => ({ ...s, notes: t }))}
            placeholder="Add a note (optional)"
            placeholderTextColor={Colors.textMuted}
            style={styles.notesInput}
            multiline
          />

          <Button
            title={isLogged ? 'Update' : isSaving ? 'Saving…' : 'Save exercise'}
            onPress={props.onSave}
            size="lg"
            style={{ marginTop: Spacing.md }}
          />
        </View>
      )}
    </View>
  );
}

// ───────── Strength input (per-set table) ─────────

function StrengthInputs(props: {
  setInputs: SetInput[];
  targetReps?: number | null;
  targetWeight?: string | null;
  onChange: (next: SetInput[]) => void;
}) {
  const update = (idx: number, field: 'reps' | 'weight', value: string) => {
    const next = [...props.setInputs];
    next[idx] = { ...next[idx], [field]: value };
    props.onChange(next);
  };

  // Show the prescribed target as the placeholder so the athlete sees the
  // goal in each field without having to look up at the header.
  const repsPlaceholder = props.targetReps ? String(props.targetReps) : '—';
  const weightPlaceholder = props.targetWeight ? props.targetWeight : '—';

  return (
    <View>
      <View style={styles.setsHeader}>
        <Text style={[styles.setsCol, { flex: 0.6 }]}>SET</Text>
        <Text style={styles.setsCol}>REPS</Text>
        <Text style={styles.setsCol}>WEIGHT</Text>
      </View>
      {props.setInputs.map((s, i) => (
        <View key={i} style={styles.setsRow}>
          <Text style={[styles.setsColValue, { flex: 0.6 }]}>{i + 1}</Text>
          <TextInput
            value={s.reps}
            onChangeText={(v) => update(i, 'reps', v)}
            keyboardType="number-pad"
            placeholder={repsPlaceholder}
            placeholderTextColor={Colors.textMuted}
            style={[styles.setsInput, { flex: 1 }]}
          />
          <TextInput
            value={s.weight}
            onChangeText={(v) => update(i, 'weight', v)}
            placeholder={weightPlaceholder}
            placeholderTextColor={Colors.textMuted}
            style={[styles.setsInput, { flex: 1 }]}
          />
        </View>
      ))}
    </View>
  );
}

// ───────── Effort selector (RPE 1–10, tap-scale) ─────────
// Replaces the freetext "how did it feel?" — a quick tap-target scale the
// athlete can hit between efforts, colour-coded easy → hard.

function EffortSelector(props: { value: number | null; onChange: (n: number) => void }) {
  const [trackW, setTrackW] = useState(0);
  // Refs so the once-created PanResponder never closes over stale width/handler.
  const trackWRef = useRef(0);
  const onChangeRef = useRef(props.onChange);
  onChangeRef.current = props.onChange;
  const lastRef = useRef<number | null>(props.value);
  lastRef.current = props.value;

  const xToValue = (x: number) => {
    const w = trackWRef.current;
    if (!w) return lastRef.current ?? 5;
    return Math.max(1, Math.min(10, Math.round((x / w) * 9) + 1));
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const v = xToValue(e.nativeEvent.locationX);
        if (v !== lastRef.current) Vibration.vibrate(8);
        onChangeRef.current(v);
      },
      onPanResponderMove: (e) => {
        const v = xToValue(e.nativeEvent.locationX);
        if (v !== lastRef.current) {
          Vibration.vibrate(6);
          onChangeRef.current(v);
        }
      },
    })
  ).current;

  const v = props.value ?? 0;
  const pct = v ? (v - 1) / 9 : 0;
  const fillColor = v ? effortColor(v) : Colors.surfaceLight;

  return (
    <View style={styles.effortWrap}>
      <View style={styles.effortHeader}>
        <Text style={styles.fieldLabel}>How did it feel?</Text>
        <Text style={[styles.effortReadout, v ? { color: fillColor } : null]}>
          {v ? `${v}/10 · ${effortLabel(v)}` : 'Drag to rate'}
        </Text>
      </View>

      <View
        style={styles.sliderHit}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          trackWRef.current = w;
          setTrackW(w);
        }}
        {...pan.panHandlers}
      >
        <View style={styles.sliderTrack}>
          <View style={[styles.sliderFill, { width: `${pct * 100}%`, backgroundColor: fillColor }]} />
        </View>
        {v > 0 && trackW > 0 ? (
          <View
            style={[
              styles.sliderThumb,
              { left: Math.max(0, Math.min(trackW - 28, pct * trackW - 14)), borderColor: fillColor },
            ]}
          >
            <Text style={styles.sliderThumbText}>{v}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.sliderScale}>
        <Text style={styles.sliderScaleText}>Easy</Text>
        <Text style={styles.sliderScaleText}>Moderate</Text>
        <Text style={styles.sliderScaleText}>Max</Text>
      </View>
    </View>
  );
}

// ───────── Cardio input (typed + Start timer) ─────────

function CardioInputs(props: {
  card: CardState;
  loaded?: boolean;
  onChangeDuration: (v: string) => void;
  onChangeDistance: (v: string) => void;
  onChangeLoad: (v: string) => void;
  onOpenTimer: () => void;
}) {
  const elapsed = liveElapsedSeconds(props.card);
  const showLiveBadge = props.card.cardioRunning;
  return (
    <View>
      <View style={styles.cardioRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Time (M:SS)</Text>
          <TextInput
            value={props.card.actualDuration}
            onChangeText={props.onChangeDuration}
            placeholder="—"
            placeholderTextColor={Colors.textMuted}
            style={styles.cardioInput}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Distance (m)</Text>
          <TextInput
            value={props.card.actualDistance}
            onChangeText={props.onChangeDistance}
            keyboardType="number-pad"
            placeholder="—"
            placeholderTextColor={Colors.textMuted}
            style={styles.cardioInput}
          />
        </View>
      </View>

      {props.loaded ? (
        <View style={{ marginTop: Spacing.sm }}>
          <Text style={styles.fieldLabel}>Weight used — total kg (exclude bodyweight)</Text>
          <TextInput
            value={props.card.actualLoad}
            onChangeText={props.onChangeLoad}
            keyboardType="numeric"
            placeholder="e.g. 48"
            placeholderTextColor={Colors.textMuted}
            style={styles.cardioInput}
          />
          <Text style={styles.loadHint}>Total across both hands. DB or KB is fine. Tap “How to” for the race load.</Text>
        </View>
      ) : null}

      <TouchableOpacity onPress={props.onOpenTimer} style={styles.timerBtn} activeOpacity={0.85}>
        <Ionicons name="stopwatch-outline" size={18} color={Colors.black} />
        <Text style={styles.timerBtnText}>
          {showLiveBadge
            ? `Stopwatch: ${formatSeconds(elapsed)} (running)`
            : elapsed > 0
            ? `Stopwatch: ${formatSeconds(elapsed)} — tap to resume`
            : 'Start timer'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ───────── CardioTimerModal — fullscreen during work ─────────

function CardioTimerModal(props: {
  visible: boolean;
  exercise: Exercise;
  card: CardState;
  paceTarget?: { perKmSeconds: number; rangeText: string; zoneLabel: string; cue: string } | null;
  onChange: (updater: (s: CardState) => CardState) => void;
  onClose: (elapsedSecs: number) => void;
}) {
  const { card, exercise, paceTarget } = props;
  // Phone is propped on a treadmill/floor mid-effort — never let it sleep
  // while the timer is up. (Only active while this modal is mounted.)
  useKeepAwake();
  const [, setTick] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  // A "run" (no station, has distance) gets a Treadmill / Open-run choice;
  // ergs (row/ski) and sleds skip straight to the basic timer.
  const isRun = !exercise.station && (exercise.distance_meters ?? 0) > 0;
  const [runMode, setRunMode] = useState<'treadmill' | 'open' | null>(isRun ? null : 'open');

  // Tick at 250ms while the timer is running, so the displayed elapsed updates.
  useEffect(() => {
    if (!card.cardioRunning) return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [card.cardioRunning]);

  const start = () => {
    props.onChange((s) => ({ ...s, cardioRunning: true, cardioStartedAt: Date.now() }));
  };

  // 5 · 4 · 3 · 2 · 1 · GO countdown before the stopwatch starts — athletes
  // need a beat to get moving (and to step onto a treadmill).
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      Vibration.vibrate(220);
      start();
      setCountdown(null);
      return;
    }
    Vibration.vibrate(15);
    const id = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(id);
    // start is stable enough; we intentionally key only on countdown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  // Hardware back on Android prompts confirm — never silently dismiss.
  useEffect(() => {
    if (!props.visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      Alert.alert('Stop timer?', 'Your elapsed time will be kept.', [
        { text: 'Keep timing', style: 'cancel' },
        { text: 'Stop', onPress: () => props.onClose(liveElapsedSeconds(card)) },
      ]);
      return true; // we handled it
    });
    return () => sub.remove();
  }, [props.visible, card]);

  const pause = () => {
    const now = liveElapsedSeconds(card);
    props.onChange((s) => ({ ...s, cardioRunning: false, cardioStartedAt: null, cardioElapsed: now }));
  };
  const stop = () => props.onClose(liveElapsedSeconds(card));
  const onStartPress = () => {
    if (card.cardioElapsed > 0) start(); // resuming — no countdown
    else setCountdown(5);
  };

  const elapsed = liveElapsedSeconds(card);

  // ── Target maths (drives "how do I know I'm done", esp. on a treadmill) ──
  const distance = exercise.distance_meters ?? 0;
  const sets = exercise.sets ?? 1;
  const perKm = paceTarget?.perKmSeconds ?? null;
  const isInterval = sets > 1 && distance > 0;
  const fmtDist = (m: number) => (m >= 1000 && m % 1000 === 0 ? `${m / 1000} km` : `${m} m`);
  const perRepSec = perKm && distance ? Math.round((perKm * distance) / 1000) : null;
  const totalTargetSec = perRepSec ? perRepSec * (isInterval ? sets : 1) : null;
  const treadmillKmh = perKm ? 3600 / perKm : null;
  const distanceLabel = distance ? (isInterval ? `${sets} × ${fmtDist(distance)}` : fmtDist(distance)) : null;
  const progress = totalTargetSec ? Math.min(1, elapsed / totalTargetSec) : 0;
  const remainingSec = totalTargetSec ? Math.max(0, totalTargetSec - elapsed) : null;
  const isTreadmill = runMode === 'treadmill';
  const picking = isRun && runMode === null;

  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        Alert.alert('Stop timer?', 'Your elapsed time will be kept.', [
          { text: 'Keep timing', style: 'cancel' },
          { text: 'Stop', onPress: stop },
        ]);
      }}
    >
      <SafeAreaView style={styles.timerModal} edges={['top', 'bottom']}>
        {picking ? (
          // ── Run mode picker ──────────────────────────────────────────────
          <>
            <Text style={styles.timerExerciseName}>{exercise.name}</Text>
            {distanceLabel && <Text style={styles.timerStation}>{distanceLabel}</Text>}
            <Text style={styles.pickerPrompt}>How are you running this?</Text>

            <TouchableOpacity
              style={styles.pickerCard}
              activeOpacity={0.85}
              onPress={() => setRunMode('treadmill')}
            >
              <Ionicons name="speedometer-outline" size={30} color={Colors.primary} />
              <Text style={styles.pickerTitle}>Treadmill</Text>
              <Text style={styles.pickerSub}>Shows your target speed, time and progress.</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pickerCard}
              activeOpacity={0.85}
              onPress={() => setRunMode('open')}
            >
              <Ionicons name="trail-sign-outline" size={30} color={Colors.primary} />
              <Text style={styles.pickerTitle}>Open run</Text>
              <Text style={styles.pickerSub}>Just a timer — run by feel.</Text>
            </TouchableOpacity>

            <Button title="Cancel" variant="ghost" size="lg" onPress={stop} style={{ marginTop: Spacing.md }} />
          </>
        ) : (
          // ── Timer (treadmill = full guidance, open = simple) ─────────────
          <>
            <Text style={styles.timerExerciseName}>{exercise.name}</Text>
            {distanceLabel && (
              <Text style={styles.timerStation}>
                {distanceLabel}
                {paceTarget ? ` · ${paceTarget.zoneLabel}` : ''}
                {isRun ? (
                  <Text onPress={!card.cardioRunning ? () => setRunMode(null) : undefined}>
                    {'   '}
                    <Text style={styles.modeChip}>
                      {isTreadmill ? '· Treadmill' : '· Open run'}
                      {!card.cardioRunning ? ' · change' : ''}
                    </Text>
                  </Text>
                ) : null}
              </Text>
            )}

            {/* Target card — both modes show target time + cue; treadmill adds speed */}
            {distance > 0 && (totalTargetSec || paceTarget) && (
              <View style={styles.timerTargetCard}>
                {totalTargetSec ? (
                  <Text style={styles.timerTargetMain}>
                    Target ≈ {formatSeconds(totalTargetSec)}
                    {paceTarget ? `  ·  ${paceTarget.rangeText}` : ''}
                  </Text>
                ) : null}
                {paceTarget?.cue ? <Text style={styles.timerCue}>{paceTarget.cue}</Text> : null}
                {isTreadmill && treadmillKmh ? (
                  <Text style={styles.timerTreadmill}>
                    Treadmill: set ≈ {treadmillKmh.toFixed(1)} km/h and run {distanceLabel}
                  </Text>
                ) : null}
              </View>
            )}

            {/* Elapsed OR the get-ready countdown */}
            {countdown !== null ? (
              <View style={styles.timerCountdownWrap}>
                <Text style={styles.timerCountdownLabel}>Get ready</Text>
                <Text style={styles.timerCountdown}>{countdown === 0 ? 'GO' : countdown}</Text>
              </View>
            ) : (
              <Text style={styles.timerElapsed}>{formatSeconds(elapsed)}</Text>
            )}

            {/* Progress bar — treadmill only (open run goes by feel) */}
            {isTreadmill && totalTargetSec && countdown === null ? (
              <View style={styles.timerProgressWrap}>
                <View style={styles.timerProgressTrack}>
                  <View style={[styles.timerProgressFill, { width: `${Math.round(progress * 100)}%` }]} />
                </View>
                <Text style={styles.timerRemaining}>
                  {remainingSec! > 0 ? `~${formatSeconds(remainingSec!)} to target` : 'Target reached 🎉'}
                </Text>
              </View>
            ) : null}

            <View style={styles.timerButtons}>
              {countdown !== null ? (
                <Button
                  title="Cancel"
                  variant="ghost"
                  size="lg"
                  onPress={() => setCountdown(null)}
                  style={{ marginBottom: Spacing.md }}
                />
              ) : !card.cardioRunning ? (
                <Button
                  title={card.cardioElapsed > 0 ? 'Resume' : 'Start'}
                  onPress={onStartPress}
                  size="lg"
                  style={{ marginBottom: Spacing.md }}
                />
              ) : (
                <Button
                  title="Pause"
                  onPress={pause}
                  variant="ghost"
                  size="lg"
                  style={{ marginBottom: Spacing.md }}
                />
              )}
              <Button title="Done" onPress={stop} size="lg" />
            </View>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}

// ───────── Form guide modal (per-exercise "How to") ─────────

function FormGuideModal(props: { visible: boolean; exercise: Exercise; onClose: () => void }) {
  const { exercise } = props;
  const guide = guideForExercise(exercise);
  return (
    <Modal visible={props.visible} animationType="slide" transparent onRequestClose={props.onClose}>
      <View style={styles.guideBackdrop}>
        <View style={styles.guideSheet}>
          <View style={styles.guideHeader}>
            <View style={styles.demoIconTile}>
              <Ionicons name={iconForExercise(exercise)} size={26} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.guideTitle}>{exercise.station || exercise.name}</Text>
              {exercise.weight ? <Text style={styles.guideWeight}>{exercise.weight}</Text> : null}
            </View>
            <TouchableOpacity onPress={props.onClose} hitSlop={12}>
              <Ionicons name="close" size={26} color={Colors.text} />
            </TouchableOpacity>
          </View>

          {/* Video slot — reviewed demo footage plays here once it exists */}
          <View style={styles.guideVideo}>
            <Ionicons name="videocam-outline" size={24} color={Colors.textMuted} />
            <Text style={styles.guideVideoText}>Video demo coming soon</Text>
          </View>

          <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
            {guide?.equipment ? (
              <View style={styles.guideEquip}>
                <Ionicons name="barbell-outline" size={16} color={Colors.primary} />
                <Text style={styles.guideEquipText}>{guide.equipment}</Text>
              </View>
            ) : null}
            {guide ? (
              <>
                {guide.steps.map((s, i) => (
                  <View key={i} style={styles.guideStepRow}>
                    <View style={styles.guideStepNum}>
                      <Text style={styles.guideStepNumText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.guideStepText}>{s}</Text>
                  </View>
                ))}
                {guide.watch ? (
                  <View style={styles.guideWatch}>
                    <Ionicons name="warning-outline" size={16} color={Colors.recoveryYellow} />
                    <Text style={styles.guideWatchText}>{guide.watch}</Text>
                  </View>
                ) : null}
              </>
            ) : (
              <Text style={styles.guideStepText}>Form guide coming soon for this movement.</Text>
            )}
          </ScrollView>

          <Button title="Got it" onPress={props.onClose} size="lg" style={{ marginTop: Spacing.md }} />
        </View>
      </View>
    </Modal>
  );
}

// ───────── styles ─────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  centerState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl, gap: Spacing.md },
  errorText: { color: Colors.textSecondary, textAlign: 'center', marginTop: Spacing.sm },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  topIcon: { minWidth: 40, height: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.sm },
  topSkip: { color: Colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.semibold },
  topCenter: { flex: 1, alignItems: 'center' },
  topTitle: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  topProgress: { color: Colors.textMuted, fontSize: FontSize.caption, marginTop: 2 },

  scroll: { padding: Spacing.md, paddingBottom: Spacing.xxl },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.sm,
    overflow: 'hidden',
  },
  cardLogged: { opacity: 0.85 },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  cardIndex: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIndexLogged: { backgroundColor: Colors.primary },
  cardIndexText: { color: Colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.semibold },
  cardHeaderText: { flex: 1 },
  cardName: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold },
  cardStation: { color: Colors.primary, fontSize: FontSize.body, marginTop: 2, fontWeight: FontWeight.medium },
  cardPrescribed: { color: Colors.text, fontSize: FontSize.body, marginTop: 3, fontWeight: FontWeight.semibold },
  cardSwap: { color: Colors.recoveryYellow, fontSize: FontSize.caption, fontWeight: FontWeight.semibold, marginTop: 4 },
  cardPace: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: FontWeight.bold, marginTop: 4 },
  cardPaceRange: { color: Colors.textSecondary, fontWeight: FontWeight.medium },
  cardPaceCue: { color: Colors.textMuted, fontSize: FontSize.caption, marginBottom: Spacing.sm, fontStyle: 'italic' },
  // Per-session equipment override
  eqPromptRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: 6 },
  eqPrompt: { color: Colors.textMuted, fontSize: FontSize.caption },
  eqPromptAction: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: FontWeight.bold },
  eqPromptDot: { color: Colors.textMuted, fontSize: FontSize.caption },
  eqUndo: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: FontWeight.semibold, marginTop: 4 },
  eqSwapBox: {
    marginTop: 6,
    paddingLeft: Spacing.sm,
    borderLeftWidth: 2,
    borderLeftColor: Colors.recoveryYellow,
  },
  eqSwapTitle: { color: Colors.recoveryYellow, fontSize: FontSize.caption, fontWeight: FontWeight.bold },
  eqSwapNote: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 1 },
  cardSkipped: { opacity: 0.6 },
  cardIndexSkipped: { backgroundColor: Colors.surfaceLight },
  cardNameSkipped: { color: Colors.textSecondary, fontSize: FontSize.body, fontWeight: FontWeight.semibold, textDecorationLine: 'line-through' },
  cardSkippedLabel: { color: Colors.textMuted, fontSize: FontSize.caption, marginTop: 2 },
  cardBody: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
  },
  cardSwapNote: { color: Colors.textMuted, fontSize: FontSize.caption, marginBottom: Spacing.sm },
  demoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  demoIconTile: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoTitle: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  demoSub: { color: Colors.textMuted, fontSize: FontSize.caption, marginTop: 1 },

  fieldLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    marginTop: Spacing.sm,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  notesInput: {
    backgroundColor: Colors.surfaceLight,
    color: Colors.text,
    fontSize: FontSize.body,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    minHeight: 52,
    marginTop: Spacing.sm,
    textAlignVertical: 'top',
  },

  // Effort selector
  effortWrap: { marginTop: Spacing.md },
  effortHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  effortReadout: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
  },
  // Effort drag slider
  sliderHit: {
    height: 44,
    justifyContent: 'center',
    marginTop: 10,
  },
  sliderTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.surfaceLight,
    overflow: 'hidden',
  },
  sliderFill: {
    height: 10,
    borderRadius: 5,
  },
  sliderThumb: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderThumbText: {
    color: Colors.text,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.black,
  },
  sliderScale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sliderScaleText: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: FontWeight.semibold,
  },

  setsHeader: {
    flexDirection: 'row',
    paddingVertical: Spacing.xs,
    gap: Spacing.sm,
  },
  setsCol: { flex: 1, color: Colors.textMuted, fontSize: FontSize.caption, fontWeight: FontWeight.semibold, letterSpacing: 0.5 },
  setsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  setsColValue: { color: Colors.text, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold },
  setsInput: {
    backgroundColor: Colors.surfaceLight,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.semibold,
    paddingHorizontal: Spacing.sm,
    minHeight: 48,
    borderRadius: BorderRadius.md,
    textAlign: 'center',
  },

  cardioRow: { flexDirection: 'row', gap: Spacing.sm },
  cardioInput: {
    backgroundColor: Colors.surfaceLight,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.semibold,
    paddingHorizontal: Spacing.md,
    minHeight: 52,
    borderRadius: BorderRadius.md,
  },
  loadHint: { color: Colors.textMuted, fontSize: FontSize.caption, marginTop: 4, lineHeight: 16 },
  timerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.md,
  },
  timerBtnText: { color: Colors.black, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold },

  finishWrap: { marginTop: Spacing.lg, gap: Spacing.sm },
  finishHint: { color: Colors.textMuted, fontSize: FontSize.caption, textAlign: 'center' },

  timerModal: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  timerExerciseName: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    textAlign: 'center',
  },
  timerStation: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.medium,
    marginTop: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  timerElapsed: {
    color: Colors.text,
    fontSize: 88,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    marginVertical: Spacing.lg,
  },
  timerButtons: { width: '100%', maxWidth: 340 },

  // Target guidance card
  timerTargetCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  timerTargetMain: {
    color: Colors.primary,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.black,
    textAlign: 'center',
  },
  timerCue: {
    color: Colors.text,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  timerTreadmill: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    textAlign: 'center',
    marginTop: 8,
  },

  // Get-ready countdown
  timerCountdownWrap: { alignItems: 'center', marginVertical: Spacing.lg },
  timerCountdownLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
    letterSpacing: 1,
  },
  timerCountdown: {
    color: Colors.primary,
    fontSize: 140,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    lineHeight: 150,
  },

  // Progress toward target
  timerProgressWrap: { width: '100%', maxWidth: 360, marginBottom: Spacing.lg },
  timerProgressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceLight,
    overflow: 'hidden',
  },
  timerProgressFill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  timerRemaining: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    textAlign: 'center',
    marginTop: 6,
  },

  // Run mode picker (Treadmill vs Open run)
  pickerPrompt: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
    marginTop: Spacing.xl,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  pickerCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  pickerTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    marginTop: Spacing.sm,
  },
  pickerSub: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: 2,
  },
  modeChip: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
  },

  // Form guide modal
  guideBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  guideSheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  guideHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  guideTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.black },
  guideWeight: { color: Colors.primary, fontSize: FontSize.body, fontWeight: FontWeight.semibold, marginTop: 2 },
  guideVideo: {
    height: 132,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: Spacing.md,
  },
  guideVideoText: { color: Colors.textMuted, fontSize: FontSize.caption },
  guideStepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, marginBottom: Spacing.sm },
  guideStepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  guideStepNumText: { color: Colors.black, fontSize: FontSize.caption, fontWeight: FontWeight.black },
  guideStepText: { color: Colors.text, fontSize: FontSize.body, flex: 1, lineHeight: 21 },
  guideWatch: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginTop: 4,
  },
  guideWatchText: { color: Colors.recoveryYellow, fontSize: FontSize.caption, flex: 1, lineHeight: 18 },
  guideEquip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
  },
  guideEquipText: { color: Colors.textSecondary, fontSize: FontSize.caption, flex: 1, lineHeight: 18 },
});

const runnaStyles = StyleSheet.create({
  scroll: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  heroIconWrap: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  heroSub: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    textAlign: 'center',
    lineHeight: 20,
  },
  summaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  summaryLabel: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    marginBottom: Spacing.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  summaryRowIdx: {
    color: Colors.textMuted,
    fontSize: FontSize.body,
    width: 18,
  },
  summaryRowText: {
    color: Colors.text,
    fontSize: FontSize.body,
    flex: 1,
  },
  summaryRowPace: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    marginTop: 1,
  },
  summaryEmpty: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontStyle: 'italic',
  },
  section: {
    marginBottom: Spacing.md,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: Spacing.xs + 2,
  },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
  },
  notes: { minHeight: 80, textAlignVertical: 'top' },
  footer: {
    padding: Spacing.md,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
