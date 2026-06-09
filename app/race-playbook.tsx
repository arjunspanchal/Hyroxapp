import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../src/lib/constants';
import { useProfile } from '../src/hooks/useProfile';
import { usePRs } from '../src/hooks/usePRs';
import {
  predictHyroxFinish,
  formatSecondsAsClock,
  type PRsInput,
} from '../src/lib/pacingCalculator';

type Tab = 'thisweek' | 'raceday' | 'pacing' | 'recovery';

const TABS: Array<{ key: Tab; label: string; icon: keyof typeof import('@expo/vector-icons').Ionicons.glyphMap }> = [
  { key: 'thisweek', label: 'Taper', icon: 'leaf-outline' },
  { key: 'raceday',  label: 'Race day', icon: 'flag-outline' },
  { key: 'pacing',   label: 'Pacing', icon: 'speedometer-outline' },
  { key: 'recovery', label: 'Recovery', icon: 'bed-outline' },
];

export default function RacePlaybookScreen() {
  const [tab, setTab] = useState<Tab>('thisweek');
  const { profile } = useProfile();
  const { library, loading } = usePRs();

  // Build PRsInput shape from library data.
  const prs = useMemo<PRsInput | null>(() => {
    if (!library) return null;
    const find = (slug: string) => {
      for (const cat of library.categories) {
        for (const def of cat.definitions) {
          if (def.slug === slug && def.current) return def.current.value;
        }
      }
      return null;
    };
    return {
      five_km_seconds: profile?.most_recent_5km_pr_seconds ?? find('5km_run'),
      one_km_seconds: find('1km_run'),
      ten_km_seconds: find('10km_run'),
      skierg_1000m: find('skierg_1000m'),
      sled_push_lane: find('sled_push_lane'),
      sled_pull_lane: find('sled_pull_lane'),
      burpee_bj_80m: find('burpee_bj_80m'),
      rowing_1000m: find('rowing_1000m'),
      farmers_lane: find('farmers_lane'),
      sandbag_lunges_lane: find('sandbag_lunges_lane'),
      wall_balls_for_time: find('wall_balls_for_time'),
    };
  }, [library, profile]);

  const prediction = useMemo(() => (prs ? predictHyroxFinish(prs) : null), [prs]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Race playbook</Text>
        <View style={styles.headerBtn} />
      </View>

      {/* Tab strip */}
      <View style={styles.tabStrip}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[styles.tab, active && styles.tabActive]}
              activeOpacity={0.85}
            >
              <Ionicons name={t.icon} size={16} color={active ? Colors.primary : Colors.textMuted} />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === 'thisweek' && <ThisWeekSection />}
        {tab === 'raceday' && <RaceDaySection />}
        {tab === 'pacing' && (
          loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={Colors.primary} />
            </View>
          ) : (
            <PacingSection prs={prs} prediction={prediction} />
          )
        )}
        {tab === 'recovery' && <RecoverySection />}
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Section components ────────────────────────────────────────────────

function ThisWeekSection() {
  return (
    <View style={styles.section}>
      <Hero
        icon="leaf-outline"
        title="Race week — trust the work"
        subtitle="Volume drops 40-60%. Intensity stays sharp but short. Don't chase fitness — you already have it."
      />
      <Checklist
        label="Monday – Tuesday"
        items={[
          'Easy Z2 run — 30 min max',
          '15-20 min mobility / foam roll',
          'Sleep 8h+ priority',
        ]}
      />
      <Checklist
        label="Wednesday – Thursday"
        items={[
          '20 min easy run + 4 × 200m strides',
          'Short station refresher (2-3 rounds light)',
          'Hydrate 3L+ water per day',
        ]}
      />
      <Checklist
        label="Friday"
        items={[
          'Rest day — walk and stretch only',
          'Carb-up dinner (familiar foods)',
          'Pack race-day kit (see Race day tab)',
          'Lights out 9-10pm',
        ]}
      />
      <Checklist
        label="Saturday (eve before race)"
        items={[
          '10-15 min easy shake-out',
          'Visualize race plan',
          'Carbs + protein dinner — eaten by 7pm',
          'Sleep 9h+',
        ]}
      />
    </View>
  );
}

function RaceDaySection() {
  return (
    <View style={styles.section}>
      <Hero
        icon="flag-outline"
        title="Race day"
        subtitle="Wake up, fuel right, arrive early. Stick to your plan — don't chase others off the start line."
      />
      <Checklist
        label="3 hours before"
        items={[
          'Wake up, hydrate (500ml water + electrolyte)',
          'Familiar breakfast: oats, banana, coffee',
          'Easy walk 10-15 min',
          'Check gear bag one more time',
        ]}
      />
      <Checklist
        label="1 hour before"
        items={[
          'Arrive at venue, register, bag drop',
          'Walk Roxzone, note station positions',
          'Bathroom (twice if needed)',
        ]}
      />
      <Checklist
        label="30 minutes before"
        items={[
          'Dynamic warm-up: leg swings, squats, lunges',
          '5 min easy jog',
          'Sip electrolyte drink',
          'Visualize first run pace',
        ]}
      />
      <Checklist
        label="Gear checklist"
        items={[
          'Race day singlet / shirt (tested in training)',
          'Compression shorts / shorts',
          'Trainers — non-marking sole (tested)',
          'Gloves (wall balls + sandbag if you train with them)',
          'Belt / chalk if used',
          'Bib, race confirmation, ID',
          'Phone, charger, headphones',
          'Post-race change of clothes',
          'Water bottle, snacks (banana, gel)',
        ]}
      />
    </View>
  );
}

function PacingSection({
  prs,
  prediction,
}: {
  prs: ReturnType<typeof Object> extends never ? never : any;
  prediction: ReturnType<typeof predictHyroxFinish> | null;
}) {
  if (!prediction) {
    return (
      <View style={styles.section}>
        <Hero
          icon="speedometer-outline"
          title="Pacing prediction"
          subtitle="Log a 5km PR to unlock your race-time prediction. The more station PRs you log, the sharper the estimate."
        />
        <TouchableOpacity
          style={styles.ctaButton}
          onPress={() => router.push({ pathname: '/add-pr', params: { slug: '5km_run' } })}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={18} color={Colors.black} />
          <Text style={styles.ctaButtonText}>Add 5km PR</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.predictionCard}>
        <Text style={styles.predictionLabel}>PREDICTED FINISH</Text>
        <Text style={styles.predictionValue}>{formatSecondsAsClock(prediction.totalSeconds)}</Text>
        <Text style={styles.predictionMeta}>
          {Math.round(prediction.confidence * 100)}% based on your PRs · run pace ~{Math.floor(prediction.runPaceSecondsPerKm / 60)}:{String(prediction.runPaceSecondsPerKm % 60).padStart(2, '0')}/km
        </Text>
      </View>

      <Text style={styles.subhead}>Per-segment breakdown</Text>
      {prediction.segments.map((seg, i) => (
        <View key={i} style={styles.segmentRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.segmentLabel}>{seg.label}</Text>
            {seg.source === 'estimated' && (
              <Text style={styles.segmentEstimated}>{seg.hint || 'Estimated'}</Text>
            )}
          </View>
          <Text style={[styles.segmentTime, seg.source === 'pr' && styles.segmentTimePr]}>
            {formatSecondsAsClock(seg.seconds)}
          </Text>
        </View>
      ))}

      <View style={styles.helper}>
        <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
        <Text style={styles.helperText}>
          Predictions are rough. Real race-day variables (heat, crowd, station traffic, your nerves) can swing the total ±5-10 min. Use this as a pacing target, not a guarantee.
        </Text>
      </View>
    </View>
  );
}

function RecoverySection() {
  return (
    <View style={styles.section}>
      <Hero
        icon="bed-outline"
        title="Post-race recovery"
        subtitle="The hard part is over. Now respect the work — recovery starts the moment you cross the line."
      />
      <Checklist
        label="First 30 minutes"
        items={[
          'Walk for 5-10 minutes — don\'t sit immediately',
          'Hydrate: 500ml-1L electrolyte drink',
          'Easy stretch — calves, hamstrings, hip flexors',
        ]}
      />
      <Checklist
        label="First 2 hours"
        items={[
          '20-30g protein + carbs within the window',
          'Cold shower or ice bath if available',
          'Compression gear if you packed it',
        ]}
      />
      <Checklist
        label="Race day evening"
        items={[
          'Carb-heavy dinner — replenish glycogen',
          'Avoid alcohol (delays recovery)',
          'Sleep 9h+ that night',
        ]}
      />
      <Checklist
        label="Next 3-5 days"
        items={[
          'Zone 1 walking only',
          'Daily mobility 15-20 min',
          'Resume light training when soreness fades',
          'Update your race result in the Races screen',
        ]}
      />
    </View>
  );
}

// ── Shared sub-components ─────────────────────────────────────────────

function Hero({
  icon,
  title,
  subtitle,
}: {
  icon: keyof typeof import('@expo/vector-icons').Ionicons.glyphMap;
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.hero}>
      <View style={styles.heroIcon}>
        <Ionicons name={icon} size={28} color={Colors.primary} />
      </View>
      <Text style={styles.heroTitle}>{title}</Text>
      <Text style={styles.heroSub}>{subtitle}</Text>
    </View>
  );
}

function Checklist({ label, items }: { label: string; items: string[] }) {
  return (
    <View style={styles.checklist}>
      <Text style={styles.checklistLabel}>{label}</Text>
      {items.map((item, i) => (
        <View key={i} style={styles.checkItem}>
          <View style={styles.checkBox}>
            <Ionicons name="checkmark" size={14} color={Colors.primary} />
          </View>
          <Text style={styles.checkText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2 },

  tabStrip: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.xs,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
  },
  tabActive: { backgroundColor: Colors.primaryMuted },
  tabText: { color: Colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.semibold },
  tabTextActive: { color: Colors.primary, fontWeight: FontWeight.bold },

  scroll: { padding: Spacing.md, paddingBottom: Spacing.xxl },
  section: { gap: Spacing.md },

  hero: { alignItems: 'center', paddingVertical: Spacing.md, gap: Spacing.xs },
  heroIcon: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { color: Colors.text, fontSize: FontSize.heading, fontWeight: FontWeight.bold, letterSpacing: -0.2, marginTop: Spacing.xs },
  heroSub: { color: Colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', lineHeight: 20, paddingHorizontal: Spacing.sm },

  checklist: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  checklistLabel: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: Spacing.sm,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingVertical: 4,
  },
  checkBox: {
    width: 20, height: 20, borderRadius: 4,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center', justifyContent: 'center',
    marginTop: 2,
  },
  checkText: { color: Colors.text, fontSize: FontSize.body, flex: 1, lineHeight: 20 },

  centerState: { alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.xl },

  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm + 4,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    alignSelf: 'center',
    marginTop: Spacing.md,
  },
  ctaButtonText: { color: Colors.black, fontSize: FontSize.body, fontWeight: FontWeight.bold },

  predictionCard: {
    backgroundColor: Colors.surfaceTint,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryMuted,
  },
  predictionLabel: {
    color: Colors.primary,
    fontSize: 10,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.5,
  },
  predictionValue: {
    color: Colors.text,
    fontSize: FontSize.hero,
    fontWeight: FontWeight.black,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
    marginTop: 4,
  },
  predictionMeta: { color: Colors.textSecondary, fontSize: FontSize.caption, marginTop: 2, textAlign: 'center' },

  subhead: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  segmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 2,
    marginBottom: 4,
  },
  segmentLabel: { color: Colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold },
  segmentEstimated: { color: Colors.textMuted, fontSize: FontSize.caption, fontStyle: 'italic', marginTop: 2 },
  segmentTime: { color: Colors.textSecondary, fontSize: FontSize.body, fontVariant: ['tabular-nums'], fontWeight: FontWeight.semibold },
  segmentTimePr: { color: Colors.primary, fontWeight: FontWeight.bold },

  helper: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceTint,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'flex-start',
    marginTop: Spacing.sm,
  },
  helperText: { color: Colors.textSecondary, fontSize: FontSize.caption, lineHeight: 18, flex: 1 },
});
