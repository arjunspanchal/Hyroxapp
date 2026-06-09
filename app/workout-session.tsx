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
  if (ex.station || (ex.distance_meters ?? 0) > 0 || (ex.duration_seconds ?? 0) > 0) {
    return 'cardio';
  }
  if ((ex.sets ?? 0) > 0 && (ex.reps ?? 0) > 0) return 'strength';
  return 'freeform';
}

function liveElapsedSeconds(card: CardState): number {
  if (card.cardioRunning && card.cardioStartedAt != null) {
    return card.cardioElapsed + Math.floor((Date.now() - card.cardioStartedAt) / 1000);
  }
  return card.cardioElapsed;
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
    addExerciseLogId,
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

  // Auto-expand first unlogged exercise on load.
  useEffect(() => {
    if (!annotatedWorkout || expandedId !== null) return;
    const first = annotatedWorkout.exercises.find((e) => !loggedExerciseIds.has(e.id));
    if (first) setExpandedId(first.id);
  }, [annotatedWorkout, loggedExerciseIds, expandedId]);

  // ── per-card save handler. Persistence is sacred — payloads match the
  //    pre-rework shape exactly. Sets POST one row per filled set; cardio
  //    POSTs one row with duration/distance; freeform POSTs one row with notes.
  const saveExercise = async (exercise: Exercise, card: CardState) => {
    if (!workout || savingId) return;
    setSavingId(exercise.id);
    try {
      const mode = getExerciseInputMode(exercise);
      let savedAny = false;

      if (mode === 'strength') {
        for (let i = 0; i < card.setInputs.length; i++) {
          const s = card.setInputs[i];
          const reps = s.reps ? parseInt(s.reps, 10) : NaN;
          const weight = s.weight?.trim();
          if (!weight && isNaN(reps)) continue;
          const body: any = {
            exercise_id: exercise.id,
            set_number: i + 1,
          };
          if (!isNaN(reps)) body.actual_reps = reps;
          if (weight) body.actual_weight = weight;
          if (i === card.setInputs.length - 1 && card.notes.trim()) body.notes = card.notes.trim();
          try {
            const r = await api.post<{ exercise_log: ExerciseLog }>(
              `/api/workouts/${workout.id}/exercise-logs`,
              body
            );
            addExerciseLogId(r.exercise_log.id);
            savedAny = true;
          } catch (err: any) {
            console.warn('Failed to save set', i + 1, err.message);
          }
        }
      } else if (mode === 'cardio') {
        // Prefer the live stopwatch elapsed if running or paused with non-zero
        // elapsed; fall back to typed actualDuration.
        const elapsed = liveElapsedSeconds(card);
        const body: any = {
          exercise_id: exercise.id,
          set_number: 1,
        };
        if (elapsed > 0) {
          body.actual_duration_seconds = elapsed;
        } else if (card.actualDuration) {
          const secs = parseMinSec(card.actualDuration);
          if (secs !== null) body.actual_duration_seconds = secs;
        }
        if (card.actualDistance) {
          const dist = parseInt(card.actualDistance, 10);
          if (!isNaN(dist)) body.actual_distance_meters = dist;
        }
        if (card.notes.trim()) body.notes = card.notes.trim();
        try {
          const r = await api.post<{ exercise_log: ExerciseLog }>(
            `/api/workouts/${workout.id}/exercise-logs`,
            body
          );
          addExerciseLogId(r.exercise_log.id);
          savedAny = true;
        } catch (err: any) {
          console.warn('Failed to save cardio log:', err.message);
        }
      } else {
        if (card.notes.trim()) {
          const body = {
            exercise_id: exercise.id,
            set_number: 1,
            notes: card.notes.trim(),
          };
          try {
            const r = await api.post<{ exercise_log: ExerciseLog }>(
              `/api/workouts/${workout.id}/exercise-logs`,
              body
            );
            addExerciseLogId(r.exercise_log.id);
            savedAny = true;
          } catch (err: any) {
            console.warn('Failed to save freeform log:', err.message);
          }
        }
      }

      if (savedAny) {
        setCardState(exercise.id, (s) => ({ ...s, loggedAt: new Date().toISOString() }));
        markExerciseLogged(exercise.id);
        Vibration.vibrate(30);
        // Auto-collapse and advance focus to next unlogged exercise
        const nextUnlogged = annotatedWorkout?.exercises.find(
          (e) => e.id !== exercise.id && !loggedExerciseIds.has(e.id)
        );
        setExpandedId(nextUnlogged ? nextUnlogged.id : null);
      }
    } finally {
      setSavingId(null);
    }
  };

  // ── save-and-finish: navigate to summary, with confirm if partial.
  const finishAndNavigate = () => {
    if (!workout) return;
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
                  <Text style={runnaStyles.summaryRowText}>
                    {ex.name}
                    {ex.distance_meters ? ` · ${formatDistance(ex.distance_meters, units)}` : ''}
                    {ex.sets && ex.sets > 1 ? ` × ${ex.sets}` : ''}
                    {ex.duration_seconds ? ` · ${Math.round(ex.duration_seconds / 60)} min` : ''}
                  </Text>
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
  annotation?: { swap?: { altName: string; note: string }; paceTarget?: { rangeText: string } };
  card: CardState | undefined;
  isLogged: boolean;
  isExpanded: boolean;
  isSaving: boolean;
  units: UnitsPreference;
  onToggle: () => void;
  onChangeCard: (updater: (s: CardState) => CardState) => void;
  onSave: () => void;
  onOpenCardio: () => void;
}) {
  const { exercise, annotation, card, isLogged, isExpanded, isSaving, units } = props;
  if (!card) return null;
  const mode = getExerciseInputMode(exercise);

  // Prescribed details (always visible)
  const prescribedBits: string[] = [];
  if (exercise.sets) prescribedBits.push(`${exercise.sets} sets`);
  if (exercise.reps) prescribedBits.push(`${exercise.reps} reps`);
  if (exercise.weight) prescribedBits.push(exercise.weight);
  if (exercise.duration_seconds) prescribedBits.push(formatSeconds(exercise.duration_seconds));
  if (exercise.distance_meters) prescribedBits.push(formatDistance(exercise.distance_meters, units));
  if (annotation?.paceTarget) prescribedBits.push(annotation.paceTarget.rangeText);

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
            {annotation?.swap && (
              <Text style={styles.cardSwap}>
                Swap: {exercise.station} → {annotation.swap.altName}
              </Text>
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
          {annotation?.swap && <Text style={styles.cardSwapNote}>{annotation.swap.note}</Text>}

          {mode === 'strength' && (
            <StrengthInputs
              setInputs={card.setInputs}
              onChange={(next) => props.onChangeCard((s) => ({ ...s, setInputs: next }))}
            />
          )}

          {mode === 'cardio' && (
            <CardioInputs
              card={card}
              onChangeDuration={(v) =>
                props.onChangeCard((s) => ({ ...s, actualDuration: v }))
              }
              onChangeDistance={(v) =>
                props.onChangeCard((s) => ({ ...s, actualDistance: v }))
              }
              onOpenTimer={props.onOpenCardio}
            />
          )}

          <Text style={styles.fieldLabel}>Notes</Text>
          <TextInput
            value={card.notes}
            onChangeText={(t) => props.onChangeCard((s) => ({ ...s, notes: t }))}
            placeholder="How did it feel?"
            placeholderTextColor={Colors.textMuted}
            style={styles.notesInput}
            multiline
          />

          <Button
            title={isLogged ? 'Update' : isSaving ? 'Saving…' : 'Save exercise'}
            onPress={props.onSave}
            size="md"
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
  onChange: (next: SetInput[]) => void;
}) {
  const update = (idx: number, field: 'reps' | 'weight', value: string) => {
    const next = [...props.setInputs];
    next[idx] = { ...next[idx], [field]: value };
    props.onChange(next);
  };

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
            placeholder="—"
            placeholderTextColor={Colors.textMuted}
            style={[styles.setsInput, { flex: 1 }]}
          />
          <TextInput
            value={s.weight}
            onChangeText={(v) => update(i, 'weight', v)}
            placeholder="—"
            placeholderTextColor={Colors.textMuted}
            style={[styles.setsInput, { flex: 1 }]}
          />
        </View>
      ))}
    </View>
  );
}

// ───────── Cardio input (typed + Start timer) ─────────

function CardioInputs(props: {
  card: CardState;
  onChangeDuration: (v: string) => void;
  onChangeDistance: (v: string) => void;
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
  onChange: (updater: (s: CardState) => CardState) => void;
  onClose: (elapsedSecs: number) => void;
}) {
  const { card } = props;
  const [tick, setTick] = useState(0);

  // Tick at 250ms while the timer is running, so the displayed elapsed updates.
  useEffect(() => {
    if (!card.cardioRunning) return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [card.cardioRunning]);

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

  const elapsed = liveElapsedSeconds(card);

  const start = () => {
    props.onChange((s) => ({
      ...s,
      cardioRunning: true,
      cardioStartedAt: Date.now(),
      // cardioElapsed unchanged — accumulates across pauses
    }));
  };
  const pause = () => {
    const now = liveElapsedSeconds(card);
    props.onChange((s) => ({
      ...s,
      cardioRunning: false,
      cardioStartedAt: null,
      cardioElapsed: now,
    }));
  };
  const stop = () => props.onClose(liveElapsedSeconds(card));

  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        // iOS "swipe down" doesn't fire here in fullScreen, but Android back will.
        // The Android handler above catches it; this is the fallback for safety.
        Alert.alert('Stop timer?', 'Your elapsed time will be kept.', [
          { text: 'Keep timing', style: 'cancel' },
          { text: 'Stop', onPress: stop },
        ]);
      }}
    >
      <SafeAreaView style={styles.timerModal} edges={['top', 'bottom']}>
        <Text style={styles.timerExerciseName}>{props.exercise.name}</Text>
        {props.exercise.station && (
          <Text style={styles.timerStation}>{props.exercise.station}</Text>
        )}

        <Text style={styles.timerElapsed}>{formatSeconds(elapsed)}</Text>

        <View style={styles.timerButtons}>
          {!card.cardioRunning ? (
            <Button
              title={card.cardioElapsed > 0 ? 'Resume' : 'Start'}
              onPress={start}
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
      </SafeAreaView>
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
  cardName: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  cardStation: { color: Colors.primary, fontSize: FontSize.caption, marginTop: 2 },
  cardPrescribed: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 },
  cardSwap: { color: Colors.recoveryYellow, fontSize: FontSize.caption, fontWeight: FontWeight.semibold, marginTop: 4 },
  cardBody: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
  },
  cardSwapNote: { color: Colors.textMuted, fontSize: FontSize.caption, marginBottom: Spacing.sm },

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
    minHeight: 60,
    textAlignVertical: 'top',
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
  setsColValue: { color: Colors.textSecondary, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  setsInput: {
    backgroundColor: Colors.surfaceLight,
    color: Colors.text,
    fontSize: FontSize.body,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    borderRadius: BorderRadius.sm,
    textAlign: 'center',
  },

  cardioRow: { flexDirection: 'row', gap: Spacing.sm },
  cardioInput: {
    backgroundColor: Colors.surfaceLight,
    color: Colors.text,
    fontSize: FontSize.body,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  timerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
  },
  timerBtnText: { color: Colors.black, fontSize: FontSize.body, fontWeight: FontWeight.semibold },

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
    fontSize: 96,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    marginVertical: Spacing.xxl,
  },
  timerButtons: { width: '100%', maxWidth: 320 },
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
