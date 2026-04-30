import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { api } from '../../src/lib/api';
import { Button } from '../../src/components/Button';
import { OnboardingStep } from '../../src/components/OnboardingStep';
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
  ExperienceLevels,
  type ExperienceLevel,
  Divisions,
  type Division,
  Genders,
  type Gender,
  SessionDurations,
  Motivations,
  EquipmentList,
  hyroxCategoryForAge,
} from '../../src/lib/constants';

const TOTAL_STEPS = 9;

const LEVEL_INFO: Record<ExperienceLevel, { label: string; desc: string; tag: string }> = {
  beginner: { label: 'Beginner', desc: 'Finish my first HYROX', tag: 'NEW' },
  intermediate: { label: 'Intermediate', desc: 'Beat my personal best', tag: 'PB' },
  competitive: { label: 'Competitive', desc: 'Podium or qualify', tag: 'PRO' },
};

const DIVISION_INFO: Record<Division, { desc: string; icon: keyof typeof Ionicons.glyphMap }> = {
  Open:    { desc: 'Standard singles division', icon: 'person-outline' },
  Pro:     { desc: 'Heavier weights, elite field', icon: 'trophy-outline' },
  Doubles: { desc: 'Split stations with a partner', icon: 'people-outline' },
  Relay:   { desc: '4-person team', icon: 'git-network-outline' },
};

const RACE_COUNT_OPTIONS = ['1', '2-3', '4-5', '6+'];
const DAYS_OPTIONS = [3, 4, 5, 6];
const DAY_CHIPS = [
  { idx: 0, label: 'Mon' },
  { idx: 1, label: 'Tue' },
  { idx: 2, label: 'Wed' },
  { idx: 3, label: 'Thu' },
  { idx: 4, label: 'Fri' },
  { idx: 5, label: 'Sat' },
  { idx: 6, label: 'Sun' },
];

export default function OnboardingScreen() {
  const { setOnboarded, user } = useAuth();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Step 1: Gender
  const [gender, setGender] = useState<Gender | null>(null);

  // Step 2: Age
  const [ageStr, setAgeStr] = useState('');
  const age = useMemo(() => {
    const n = parseInt(ageStr, 10);
    return Number.isFinite(n) ? n : null;
  }, [ageStr]);
  const hyroxCategory = useMemo(() => (age ? hyroxCategoryForAge(age) : null), [age]);

  // Step 3: Division
  const [division, setDivision] = useState<Division | null>(null);

  // Step 4: Experience + goal level
  const [hasDoneHyrox, setHasDoneHyrox] = useState<boolean | null>(null);
  const [raceCount, setRaceCount] = useState<string | null>(null);
  const [bestTime, setBestTime] = useState('');
  const [level, setLevel] = useState<ExperienceLevel | null>(null);
  const [motivation, setMotivation] = useState<string | null>(null);

  // Step 5: Next race
  const [raceName, setRaceName] = useState('');
  const [raceDate, setRaceDate] = useState('');

  // Step 6: Schedule
  const [daysPerWeek, setDaysPerWeek] = useState(4);
  const [trainingDays, setTrainingDays] = useState<number[]>([]);
  const [sessionDuration, setSessionDuration] = useState<number | null>(55);

  // Step 7: Equipment (inverted: select what you DON'T have)
  const [fullGymAccess, setFullGymAccess] = useState(true);
  const [missingEquipment, setMissingEquipment] = useState<string[]>([]);

  // Step 8: Cardio baseline
  const [fiveKTime, setFiveKTime] = useState('');
  const [fiveKSkipped, setFiveKSkipped] = useState(false);
  const [row500, setRow500] = useState('');
  const [row500Skipped, setRow500Skipped] = useState(false);

  // Step 9: Strength baseline
  const [wallBalls, setWallBalls] = useState('');
  const [wallBallsSkipped, setWallBallsSkipped] = useState(false);
  const [bodyWeight, setBodyWeight] = useState('');
  const [deadlift, setDeadlift] = useState('');
  const [deadliftSkipped, setDeadliftSkipped] = useState(false);
  const [plank, setPlank] = useState('');
  const [plankSkipped, setPlankSkipped] = useState(false);

  const toggleDay = (idx: number) => {
    setTrainingDays((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
    );
  };

  const toggleMissing = (item: string) => {
    setMissingEquipment((prev) =>
      prev.includes(item) ? prev.filter((e) => e !== item) : [...prev, item]
    );
  };

  const validateStep = (): string | null => {
    if (step === 1 && !gender) return 'Please select a gender.';
    if (step === 2 && (!age || age < 12)) return 'Please enter your age.';
    if (step === 3 && !division) return 'Please pick a division.';
    if (step === 4) {
      if (hasDoneHyrox === null) return 'Have you done HYROX before?';
      if (!level) return 'Pick your goal level.';
    }
    if (step === 6) {
      if (trainingDays.length !== daysPerWeek) {
        return `Select ${daysPerWeek} training day${daysPerWeek === 1 ? '' : 's'}.`;
      }
      if (!sessionDuration) return 'Pick a session length.';
    }
    return null;
  };

  const nextStep = () => {
    const err = validateStep();
    if (err) {
      Alert.alert('Almost there', err);
      return;
    }
    if (step < TOTAL_STEPS) setStep(step + 1);
    else handleComplete();
  };

  const prevStep = () => {
    if (step > 1) setStep(step - 1);
  };

  const parseTimeMMSS = (s: string): number | null => {
    if (!s) return null;
    const parts = s.split(':');
    if (parts.length !== 2) return null;
    const m = parseInt(parts[0], 10);
    const sec = parseInt(parts[1], 10);
    if (!Number.isFinite(m) || !Number.isFinite(sec)) return null;
    return m * 60 + sec;
  };

  const parseTimeHMS = (s: string): number | null => {
    if (!s) return null;
    const parts = s.split(':');
    if (parts.length === 3) {
      const [h, m, sec] = parts.map((p) => parseInt(p, 10));
      if ([h, m, sec].some((n) => !Number.isFinite(n))) return null;
      return h * 3600 + m * 60 + sec;
    }
    if (parts.length === 2) {
      const [h, m] = parts.map((p) => parseInt(p, 10));
      if ([h, m].some((n) => !Number.isFinite(n))) return null;
      return h * 3600 + m * 60;
    }
    return null;
  };

  const handleComplete = async () => {
    setLoading(true);
    try {
      if (!user) throw new Error('Not signed in');

      const fiveKSeconds = fiveKSkipped ? null : parseTimeMMSS(fiveKTime);
      const row500Seconds = row500Skipped ? null : parseTimeMMSS(row500);
      const bestTimeSeconds = parseTimeHMS(bestTime);
      const bodyWeightKg = bodyWeight ? parseFloat(bodyWeight) : null;
      const deadliftKg = deadliftSkipped || !deadlift ? null : parseFloat(deadlift);
      const deadliftRatio =
        deadliftKg && bodyWeightKg && bodyWeightKg > 0 ? deadliftKg / bodyWeightKg : null;
      const wallBallReps = wallBallsSkipped || !wallBalls ? null : parseInt(wallBalls, 10);
      const plankSec = plankSkipped || !plank ? null : parseInt(plank, 10);

      const availableEquipment = fullGymAccess
        ? [...EquipmentList]
        : EquipmentList.filter((e) => !missingEquipment.includes(e));

      const { error: profileErr } = await supabase
        .from('profiles')
        .update({
          onboarded: true,
          // demographics
          gender,
          age,
          hyrox_category: hyroxCategory,
          division,
          // experience
          has_done_hyrox: hasDoneHyrox,
          race_count: raceCount,
          best_time_seconds: bestTimeSeconds,
          experience_level: level,
          motivation,
          // race
          race_name: raceName || null,
          race_date: raceDate || null,
          // schedule
          days_per_week: daysPerWeek,
          training_day_indices: trainingDays,
          session_duration_min: sessionDuration,
          // equipment
          available_equipment: availableEquipment,
          // fitness baseline (5K time is now a pr_records entry, not a
          // profile column — recorded after the profile UPSERT below.)
          row_500m_seconds: row500Seconds,
          wall_ball_unbroken: wallBallReps,
          body_weight_kg: bodyWeightKg,
          deadlift_ratio: deadliftRatio,
          plank_hold_seconds: plankSec,
        })
        .eq('user_id', user.id);
      if (profileErr) throw profileErr;

      // Record 5K time as a manual pr_records entry. Non-blocking — if
      // it fails the user can re-enter from profile-edit.
      if (fiveKSeconds !== null) {
        const today = new Date();
        const achievedOn = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        try {
          await api.post('/api/prs', {
            definition_slug: '5km_run',
            value: fiveKSeconds,
            achieved_on: achievedOn,
          });
        } catch (prErr: any) {
          // INTENTIONAL non-blocking: if the PR save fails for any
          // reason (network, dup-date 409 from a prior onboarding
          // attempt, server hiccup), let onboarding finish anyway. The
          // user can re-enter their 5K from profile-edit. v1 accepted
          // behavior — not a bug. Same swallow pattern as profile-edit.tsx.
          console.warn('5K PR save failed during onboarding:', prErr?.message);
        }
      }

      await supabase.auth.updateUser({ data: { onboarded: true } });

      // Assign the published intermediate plan. Non-blocking: if it fails,
      // the user retries from the Today tab. Tier/division/weakness fields
      // collected above stay on the profile for v1.1 use; the assign endpoint
      // ignores them.
      try {
        await api.post('/api/plans/assign', {
          slug: 'intermediate-open',
          version: 1,
        });
      } catch (planErr: any) {
        console.warn('Plan assign failed (user can retry from Today):', planErr?.message);
      }

      setOnboarded(true);
      router.replace('/(tabs)/today');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {step === 1 && (
          <OnboardingStep
            step={1}
            totalSteps={TOTAL_STEPS}
            title="What's your gender?"
            subtitle="Helps us calibrate your training intensity."
          >
            {Genders.map((g) => {
              const selected = gender === g;
              return (
                <TouchableOpacity
                  key={g}
                  style={[styles.selectCard, selected && styles.selectCardActive]}
                  onPress={() => setGender(g)}
                  activeOpacity={0.85}
                >
                  {selected && <View style={styles.selectBar} />}
                  <Text style={[styles.selectText, selected && styles.selectTextActive]}>{g}</Text>
                  {selected && (
                    <Ionicons
                      name="checkmark-sharp"
                      size={20}
                      color={Colors.text}
                      style={styles.selectTick}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </OnboardingStep>
        )}

        {step === 2 && (
          <OnboardingStep
            step={2}
            totalSteps={TOTAL_STEPS}
            title="How old are you?"
            subtitle="Your age helps us tailor recovery and training intensity."
          >
            <View style={styles.ageInputWrap}>
              <TextInput
                style={[styles.ageInput, focusedField === 'age' && styles.inputFocused]}
                value={ageStr}
                onChangeText={(t) => setAgeStr(t.replace(/[^0-9]/g, ''))}
                placeholder="--"
                placeholderTextColor={Colors.textMuted}
                keyboardType="number-pad"
                maxLength={3}
                onFocus={() => setFocusedField('age')}
                onBlur={() => setFocusedField(null)}
              />
              <Text style={styles.ageUnit}>years</Text>
            </View>

            {hyroxCategory && (
              <View style={styles.categoryBox}>
                <Text style={styles.categoryLabel}>HYROX CATEGORY</Text>
                <Text style={styles.categoryValue}>{hyroxCategory}</Text>
                <Text style={styles.categoryNote}>
                  You compete in the {hyroxCategory} age group.
                </Text>
              </View>
            )}
          </OnboardingStep>
        )}

        {step === 3 && (
          <OnboardingStep
            step={3}
            totalSteps={TOTAL_STEPS}
            title="Which division will you race?"
            subtitle="This shapes your training volume and intensity."
          >
            {Divisions.map((d) => {
              const selected = division === d;
              return (
                <TouchableOpacity
                  key={d}
                  style={[styles.selectCard, selected && styles.selectCardActive]}
                  onPress={() => setDivision(d)}
                  activeOpacity={0.85}
                >
                  {selected && <View style={styles.selectBar} />}
                  <Ionicons
                    name={DIVISION_INFO[d].icon}
                    size={22}
                    color={selected ? Colors.text : Colors.textSecondary}
                    style={{ marginRight: Spacing.md }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.selectText, selected && styles.selectTextActive]}>{d}</Text>
                    <Text style={styles.selectSubtext}>{DIVISION_INFO[d].desc}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </OnboardingStep>
        )}

        {step === 4 && (
          <OnboardingStep
            step={4}
            totalSteps={TOTAL_STEPS}
            title="Tell us about your HYROX"
            subtitle="Your history shapes the starting point."
          >
            <Text style={styles.questionLabel}>HAVE YOU RACED BEFORE?</Text>
            <View style={styles.yesNoRow}>
              <TouchableOpacity
                style={[styles.yesNoButton, hasDoneHyrox === true && styles.yesNoButtonActive]}
                onPress={() => setHasDoneHyrox(true)}
                activeOpacity={0.85}
              >
                <Text style={[styles.yesNoText, hasDoneHyrox === true && styles.yesNoTextActive]}>
                  YES
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.yesNoButton, hasDoneHyrox === false && styles.yesNoButtonActive]}
                onPress={() => {
                  setHasDoneHyrox(false);
                  setRaceCount(null);
                  setBestTime('');
                }}
                activeOpacity={0.85}
              >
                <Text style={[styles.yesNoText, hasDoneHyrox === false && styles.yesNoTextActive]}>
                  NO
                </Text>
              </TouchableOpacity>
            </View>

            {hasDoneHyrox === true && (
              <View style={styles.followUp}>
                <Text style={styles.questionLabel}>HOW MANY RACES?</Text>
                <View style={styles.chipRow}>
                  {RACE_COUNT_OPTIONS.map((opt) => {
                    const selected = raceCount === opt;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.chip, selected && styles.chipActive]}
                        onPress={() => setRaceCount(opt)}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.questionLabel}>BEST TOTAL TIME</Text>
                <TextInput
                  style={[styles.input, focusedField === 'bestTime' && styles.inputFocused]}
                  value={bestTime}
                  onChangeText={setBestTime}
                  placeholder="1:25:00"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="numbers-and-punctuation"
                  maxLength={7}
                  onFocus={() => setFocusedField('bestTime')}
                  onBlur={() => setFocusedField(null)}
                />
                <Text style={styles.inputHint}>FORMAT: H:MM:SS</Text>
              </View>
            )}

            {hasDoneHyrox !== null && (
              <View style={styles.followUp}>
                <Text style={styles.questionLabel}>GOAL FOR THIS RACE</Text>
                <View style={{ gap: Spacing.sm }}>
                  {ExperienceLevels.map((l) => {
                    const selected = level === l;
                    return (
                      <TouchableOpacity
                        key={l}
                        style={[styles.selectCard, selected && styles.selectCardActive]}
                        onPress={() => setLevel(l)}
                        activeOpacity={0.85}
                      >
                        {selected && <View style={styles.selectBar} />}
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.selectText, selected && styles.selectTextActive]}>
                            {LEVEL_INFO[l].label}
                          </Text>
                          <Text style={styles.selectSubtext}>{LEVEL_INFO[l].desc}</Text>
                        </View>
                        <View style={[styles.tag, selected && styles.tagActive]}>
                          <Text style={[styles.tagText, selected && styles.tagTextActive]}>
                            {LEVEL_INFO[l].tag}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.questionLabel, { marginTop: Spacing.lg }]}>
                  WHY HYROX? (OPTIONAL)
                </Text>
                <View style={styles.chipWrap}>
                  {Motivations.map((m) => {
                    const selected = motivation === m;
                    return (
                      <TouchableOpacity
                        key={m}
                        style={[styles.chip, selected && styles.chipActive]}
                        onPress={() => setMotivation(selected ? null : m)}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextActive]}>{m}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </OnboardingStep>
        )}

        {step === 5 && (
          <OnboardingStep
            step={5}
            totalSteps={TOTAL_STEPS}
            title="Your next race"
            subtitle="Skip if you don't have one booked yet."
          >
            <Text style={styles.questionLabel}>RACE NAME</Text>
            <TextInput
              style={[styles.inputField, focusedField === 'raceName' && styles.inputFocused]}
              value={raceName}
              onChangeText={setRaceName}
              placeholder="e.g. HYROX Bengaluru 2026"
              placeholderTextColor={Colors.textMuted}
              onFocus={() => setFocusedField('raceName')}
              onBlur={() => setFocusedField(null)}
            />

            <Text style={[styles.questionLabel, { marginTop: Spacing.md }]}>RACE DATE</Text>
            <TextInput
              style={[styles.inputField, focusedField === 'raceDate' && styles.inputFocused]}
              value={raceDate}
              onChangeText={setRaceDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              onFocus={() => setFocusedField('raceDate')}
              onBlur={() => setFocusedField(null)}
            />
          </OnboardingStep>
        )}

        {step === 6 && (
          <OnboardingStep
            step={6}
            totalSteps={TOTAL_STEPS}
            title="Your weekly schedule"
            subtitle="Be realistic — consistency beats intensity."
          >
            <Text style={styles.questionLabel}>DAYS PER WEEK</Text>
            <View style={styles.daysRow}>
              {DAYS_OPTIONS.map((d) => {
                const selected = daysPerWeek === d;
                return (
                  <TouchableOpacity
                    key={d}
                    style={[styles.dayButton, selected && styles.dayButtonActive]}
                    onPress={() => {
                      setDaysPerWeek(d);
                      if (trainingDays.length > d) setTrainingDays(trainingDays.slice(0, d));
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.dayText, selected && styles.dayTextActive]}>{d}</Text>
                    <Text style={[styles.dayLabel, selected && styles.dayLabelActive]}>DAYS</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.questionLabel, { marginTop: Spacing.lg }]}>WHICH DAYS?</Text>
            <View style={styles.dayChipRow}>
              {DAY_CHIPS.map(({ idx, label }) => {
                const selected = trainingDays.includes(idx);
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.dayChip, selected && styles.dayChipActive]}
                    onPress={() => toggleDay(idx)}
                    activeOpacity={0.85}
                    disabled={!selected && trainingDays.length >= daysPerWeek}
                  >
                    <Text style={[styles.dayChipText, selected && styles.dayChipTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.helperText}>
              {trainingDays.length} of {daysPerWeek} days selected
            </Text>

            <Text style={[styles.questionLabel, { marginTop: Spacing.lg }]}>SESSION LENGTH</Text>
            <View style={{ gap: Spacing.sm }}>
              {SessionDurations.map((d) => {
                const selected = sessionDuration === d.value;
                return (
                  <TouchableOpacity
                    key={d.value}
                    style={[styles.selectCard, selected && styles.selectCardActive]}
                    onPress={() => setSessionDuration(d.value)}
                    activeOpacity={0.85}
                  >
                    {selected && <View style={styles.selectBar} />}
                    <Ionicons
                      name="time-outline"
                      size={20}
                      color={selected ? Colors.text : Colors.textSecondary}
                      style={{ marginRight: Spacing.md }}
                    />
                    <Text style={[styles.selectText, selected && styles.selectTextActive]}>
                      {d.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </OnboardingStep>
        )}

        {step === 7 && (
          <OnboardingStep
            step={7}
            totalSteps={TOTAL_STEPS}
            title="Equipment access"
            subtitle="Tick items you DON'T have — we'll adapt every workout."
          >
            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleLabel}>Full HYROX gym access</Text>
                <Text style={styles.selectSubtext}>All stations available</Text>
              </View>
              <TouchableOpacity
                style={[styles.toggle, fullGymAccess && styles.toggleOn]}
                onPress={() => {
                  setFullGymAccess(!fullGymAccess);
                  if (!fullGymAccess) setMissingEquipment([]);
                }}
                activeOpacity={0.85}
              >
                <View style={[styles.toggleKnob, fullGymAccess && styles.toggleKnobOn]} />
              </TouchableOpacity>
            </View>

            {!fullGymAccess && (
              <>
                <Text style={[styles.questionLabel, { marginTop: Spacing.md }]}>
                  WHAT YOU DON'T HAVE
                </Text>
                <View style={styles.equipGrid}>
                  {EquipmentList.map((item) => {
                    const selected = missingEquipment.includes(item);
                    return (
                      <TouchableOpacity
                        key={item}
                        style={[styles.equipChip, selected && styles.equipChipActive]}
                        onPress={() => toggleMissing(item)}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.equipText, selected && styles.equipTextActive]}>
                          {item}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.hintBox}>
                  <Ionicons name="bulb-outline" size={18} color={Colors.text} />
                  <Text style={styles.hintText}>
                    Most athletes train with minimal kit and crush race day.
                  </Text>
                </View>
              </>
            )}
          </OnboardingStep>
        )}

        {step === 8 && (
          <OnboardingStep
            step={8}
            totalSteps={TOTAL_STEPS}
            title="Cardio baseline"
            subtitle="Rough numbers are fine — you can update these later."
          >
            <Text style={styles.questionLabel}>YOUR 5K TIME</Text>
            <TextInput
              style={[
                styles.input,
                focusedField === '5k' && styles.inputFocused,
                fiveKSkipped && styles.inputDisabled,
              ]}
              value={fiveKSkipped ? '' : fiveKTime}
              onChangeText={(t) => { setFiveKTime(t); setFiveKSkipped(false); }}
              placeholder="25:00"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              editable={!fiveKSkipped}
              onFocus={() => setFocusedField('5k')}
              onBlur={() => setFocusedField(null)}
            />
            <Text style={styles.inputHint}>MM:SS — sets your running zones</Text>
            <TouchableOpacity
              onPress={() => setFiveKSkipped(!fiveKSkipped)}
              style={styles.skipRow}
              activeOpacity={0.7}
            >
              <Ionicons
                name={fiveKSkipped ? 'checkbox' : 'square-outline'}
                size={18}
                color={Colors.textSecondary}
              />
              <Text style={styles.skipText}>Haven't tested — we'll estimate</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <Text style={styles.questionLabel}>500m ROW TIME</Text>
            <TextInput
              style={[
                styles.input,
                focusedField === 'row' && styles.inputFocused,
                row500Skipped && styles.inputDisabled,
              ]}
              value={row500Skipped ? '' : row500}
              onChangeText={(t) => { setRow500(t); setRow500Skipped(false); }}
              placeholder="1:50"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numbers-and-punctuation"
              maxLength={4}
              editable={!row500Skipped}
              onFocus={() => setFocusedField('row')}
              onBlur={() => setFocusedField(null)}
            />
            <Text style={styles.inputHint}>MM:SS — correlates to the HYROX 1000m row</Text>
            <TouchableOpacity
              onPress={() => setRow500Skipped(!row500Skipped)}
              style={styles.skipRow}
              activeOpacity={0.7}
            >
              <Ionicons
                name={row500Skipped ? 'checkbox' : 'square-outline'}
                size={18}
                color={Colors.textSecondary}
              />
              <Text style={styles.skipText}>Haven't tested — we'll estimate</Text>
            </TouchableOpacity>
          </OnboardingStep>
        )}

        {step === 9 && (
          <OnboardingStep
            step={9}
            totalSteps={TOTAL_STEPS}
            title="Strength & capacity"
            subtitle="Last one. Give your best estimate — you can refine later."
          >
            <Text style={styles.questionLabel}>WALL BALLS UNBROKEN</Text>
            <TextInput
              style={[
                styles.numInput,
                focusedField === 'wb' && styles.inputFocused,
                wallBallsSkipped && styles.inputDisabled,
              ]}
              value={wallBallsSkipped ? '' : wallBalls}
              onChangeText={(t) => { setWallBalls(t.replace(/[^0-9]/g, '')); setWallBallsSkipped(false); }}
              placeholder="reps"
              placeholderTextColor={Colors.textMuted}
              keyboardType="number-pad"
              maxLength={3}
              editable={!wallBallsSkipped}
              onFocus={() => setFocusedField('wb')}
              onBlur={() => setFocusedField(null)}
            />
            <Text style={styles.inputHint}>Standard: 6kg men / 4kg women</Text>
            <TouchableOpacity
              onPress={() => setWallBallsSkipped(!wallBallsSkipped)}
              style={styles.skipRow}
              activeOpacity={0.7}
            >
              <Ionicons
                name={wallBallsSkipped ? 'checkbox' : 'square-outline'}
                size={18}
                color={Colors.textSecondary}
              />
              <Text style={styles.skipText}>Haven't tested — we'll estimate</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <Text style={styles.questionLabel}>BODY WEIGHT (KG, OPTIONAL)</Text>
            <TextInput
              style={[styles.numInput, focusedField === 'bw' && styles.inputFocused]}
              value={bodyWeight}
              onChangeText={(t) => setBodyWeight(t.replace(/[^0-9.]/g, ''))}
              placeholder="kg"
              placeholderTextColor={Colors.textMuted}
              keyboardType="decimal-pad"
              maxLength={5}
              onFocus={() => setFocusedField('bw')}
              onBlur={() => setFocusedField(null)}
            />

            <Text style={[styles.questionLabel, { marginTop: Spacing.md }]}>
              DEADLIFT 1RM (KG, OPTIONAL)
            </Text>
            <TextInput
              style={[
                styles.numInput,
                focusedField === 'dl' && styles.inputFocused,
                deadliftSkipped && styles.inputDisabled,
              ]}
              value={deadliftSkipped ? '' : deadlift}
              onChangeText={(t) => { setDeadlift(t.replace(/[^0-9.]/g, '')); setDeadliftSkipped(false); }}
              placeholder="kg"
              placeholderTextColor={Colors.textMuted}
              keyboardType="decimal-pad"
              maxLength={5}
              editable={!deadliftSkipped}
              onFocus={() => setFocusedField('dl')}
              onBlur={() => setFocusedField(null)}
            />
            <Text style={styles.inputHint}>Powers sleds, farmers carries, heavy stations</Text>
            <TouchableOpacity
              onPress={() => setDeadliftSkipped(!deadliftSkipped)}
              style={styles.skipRow}
              activeOpacity={0.7}
            >
              <Ionicons
                name={deadliftSkipped ? 'checkbox' : 'square-outline'}
                size={18}
                color={Colors.textSecondary}
              />
              <Text style={styles.skipText}>Never done one — we'll estimate</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <Text style={styles.questionLabel}>PLANK HOLD (SECONDS)</Text>
            <TextInput
              style={[
                styles.numInput,
                focusedField === 'pl' && styles.inputFocused,
                plankSkipped && styles.inputDisabled,
              ]}
              value={plankSkipped ? '' : plank}
              onChangeText={(t) => { setPlank(t.replace(/[^0-9]/g, '')); setPlankSkipped(false); }}
              placeholder="seconds"
              placeholderTextColor={Colors.textMuted}
              keyboardType="number-pad"
              maxLength={4}
              editable={!plankSkipped}
              onFocus={() => setFocusedField('pl')}
              onBlur={() => setFocusedField(null)}
            />
            <Text style={styles.inputHint}>Core endurance under fatigue</Text>
            <TouchableOpacity
              onPress={() => setPlankSkipped(!plankSkipped)}
              style={styles.skipRow}
              activeOpacity={0.7}
            >
              <Ionicons
                name={plankSkipped ? 'checkbox' : 'square-outline'}
                size={18}
                color={Colors.textSecondary}
              />
              <Text style={styles.skipText}>Haven't tested — we'll estimate</Text>
            </TouchableOpacity>
          </OnboardingStep>
        )}
      </ScrollView>

      <View style={styles.nav}>
        {step > 1 ? (
          <Button title="Back" onPress={prevStep} variant="ghost" size="md" />
        ) : (
          <View />
        )}
        <Button
          title={step === TOTAL_STEPS ? 'Finish' : 'Continue'}
          onPress={nextStep}
          loading={loading}
          size="md"
          style={{ minWidth: 160 }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, paddingTop: Spacing.md, paddingBottom: Spacing.xl },

  // Question labels
  questionLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  helperText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    marginTop: Spacing.sm,
  },

  // Yes/No
  yesNoRow: { flexDirection: 'row', gap: Spacing.md },
  yesNoButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  yesNoButtonActive: {
    backgroundColor: Colors.text,
    borderColor: Colors.text,
  },
  yesNoText: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
  },
  yesNoTextActive: { color: Colors.white },

  followUp: { marginTop: Spacing.sm },

  // Selection cards (signature: left accent bar + subtle cream tint)
  selectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
    position: 'relative',
    overflow: 'hidden',
  },
  selectCardActive: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.primary,
    paddingLeft: Spacing.md + 4,
  },
  selectBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: Colors.primary,
  },
  selectText: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
  },
  selectTextActive: {
    color: Colors.text,
  },
  selectSubtext: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    marginTop: 2,
  },
  selectTick: { marginLeft: Spacing.sm },

  // Chips
  chipRow: { flexDirection: 'row', gap: Spacing.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.full,
  },
  chipActive: {
    backgroundColor: Colors.text,
    borderColor: Colors.text,
  },
  chipText: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },
  chipTextActive: { color: Colors.white },

  // Big centered input (times)
  input: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    letterSpacing: 4,
  },
  numInput: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputFocused: { borderColor: Colors.text, borderWidth: 2 },
  inputDisabled: { opacity: 0.4 },
  inputField: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputHint: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },

  // Age input
  ageInputWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginVertical: Spacing.lg,
  },
  ageInput: {
    minWidth: 120,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    color: Colors.text,
    fontSize: 56,
    fontWeight: FontWeight.black,
    textAlign: 'center',
  },
  ageUnit: {
    color: Colors.textSecondary,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.semibold,
    marginBottom: Spacing.md,
  },
  categoryBox: {
    alignItems: 'center',
    padding: Spacing.lg,
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.md,
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary,
  },
  categoryLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 3,
  },
  categoryValue: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
    marginVertical: Spacing.xs,
  },
  categoryNote: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    textAlign: 'center',
  },

  // Tag (goal level)
  tag: {
    backgroundColor: Colors.surfaceLight,
    paddingVertical: 2,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  tagActive: { backgroundColor: Colors.primaryLight },
  tagText: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1,
  },
  tagTextActive: { color: Colors.black },

  // Days per week
  daysRow: { flexDirection: 'row', gap: Spacing.sm },
  dayButton: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dayButtonActive: {
    backgroundColor: Colors.text,
    borderColor: Colors.text,
  },
  dayText: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
  },
  dayTextActive: { color: Colors.white },
  dayLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1,
    marginTop: 2,
  },
  dayLabelActive: { color: Colors.white },

  // Day of week chips
  dayChipRow: { flexDirection: 'row', gap: Spacing.xs, justifyContent: 'space-between' },
  dayChip: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.sm,
  },
  dayChipActive: {
    backgroundColor: Colors.text,
    borderColor: Colors.text,
  },
  dayChipText: {
    color: Colors.text,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
  },
  dayChipTextActive: { color: Colors.white },

  // Toggle (iOS-style)
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  toggleLabel: {
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    fontWeight: FontWeight.bold,
  },
  toggle: {
    width: 50,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  toggleOn: { backgroundColor: Colors.text },
  toggleKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.white,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  toggleKnobOn: { transform: [{ translateX: 20 }] },

  // Equipment grid
  equipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  equipChip: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.sm,
  },
  equipChipActive: {
    backgroundColor: Colors.text,
    borderColor: Colors.text,
  },
  equipText: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semibold,
  },
  equipTextActive: { color: Colors.white },

  // Hint / tip box
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  hintText: {
    flex: 1,
    color: Colors.text,
    fontSize: FontSize.body,
    lineHeight: 18,
  },

  // Skip / haven't-tested row
  skipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    alignSelf: 'center',
  },
  skipText: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    fontStyle: 'italic',
  },

  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.lg,
  },

  // Bottom nav
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
});
