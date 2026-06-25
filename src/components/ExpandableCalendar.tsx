import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import { Colors, FontWeight } from '../lib/constants';
import type { Workout } from '../types';

// ── Types ────────────────────────────────────────────────────────────────

type WorkoutLite = Pick<Workout, 'id' | 'day_number' | 'type' | 'is_completed'>;

interface PlanWeekLite {
  week_number: number;
  workouts?: WorkoutLite[];
}

interface Props {
  planStartDate?: string | null;
  planWeeks: PlanWeekLite[];
  currentWeekNumber: number;
  currentWeekStartDate: string;
  currentWeekWorkouts: WorkoutLite[];
  todayDayNumber: number;
  selectedDayNumber: number;
  /** ISO YYYY-MM-DD of the user's race day — rendered as a distinct red marker. */
  raceDate?: string | null;
  onDayPress: (dayNumber: number) => void;
  onDatePress?: (iso: string) => void;
}

// ── Constants ────────────────────────────────────────────────────────────

const DAY_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const HANDLE_HEIGHT = 38;
// Tall enough to fully contain: paddingTop(6) + week strip (~74) + handle (38).
// The strip (day label + 32px circle + dot row) measures ~70-74px; the old
// 62 budget let the bottom dot row sit behind the absolutely-positioned
// handle, clipping the day-type dots. 74 keeps the strip fully clear.
const COLLAPSED_HEIGHT = 6 + 74 + HANDLE_HEIGHT; // 118
// Week strip (62) + divider (17) + month header (30) + DOW row (18) +
// grid (6 rows × 48 + 5 gaps × 2 = 298) + paddings (10) + handle (38) ≈ 480
const EXPANDED_HEIGHT = 490;
const SPRING = { damping: 20, stiffness: 180, mass: 0.6 };

const typeColors: Record<string, string> = {
  hybrid: Colors.primary,
  run: Colors.success,
  station: Colors.error,
  recovery: Colors.textSecondary,
};

// ── Helpers ──────────────────────────────────────────────────────────────

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function mondayOfWeek(d: Date): Date {
  const jsDay = d.getDay();
  const daysFromMonday = jsDay === 0 ? 6 : jsDay - 1;
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - daysFromMonday);
  return copy;
}
function buildMonthGrid(anchor: Date): Date[][] {
  const first = startOfMonth(anchor);
  const firstMonday = mondayOfWeek(first);
  const rows: Date[][] = [];
  for (let r = 0; r < 6; r++) {
    const row: Date[] = [];
    for (let c = 0; c < 7; c++) {
      const d = new Date(firstMonday);
      d.setDate(firstMonday.getDate() + r * 7 + c);
      row.push(d);
    }
    rows.push(row);
  }
  return rows;
}

// ── Component ────────────────────────────────────────────────────────────

export function ExpandableCalendar({
  planStartDate,
  planWeeks,
  currentWeekStartDate,
  currentWeekWorkouts,
  todayDayNumber,
  selectedDayNumber,
  raceDate,
  onDayPress,
  onDatePress,
}: Props) {
  const [expanded, setExpanded] = useState(false);

  // Reanimated shared value for buttery-smooth gesture-driven height
  const height = useSharedValue(COLLAPSED_HEIGHT);

  // Sync shared value when expanded state toggles (animated spring)
  useEffect(() => {
    height.value = withSpring(
      expanded ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT,
      SPRING
    );
  }, [expanded, height]);

  const setExpandedJS = (v: boolean) => setExpanded(v);

  // Pan gesture — runs on the UI thread for 60/120fps response
  const pan = Gesture.Pan()
    .onBegin(() => {
      // No-op; shared value stays where it is
    })
    .onUpdate((e) => {
      const base = expanded ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT;
      const next = Math.max(
        COLLAPSED_HEIGHT,
        Math.min(EXPANDED_HEIGHT, base + e.translationY)
      );
      height.value = next;
    })
    .onEnd((e) => {
      const base = expanded ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT;
      const endValue = base + e.translationY;
      const velocityOpen = e.velocityY > 500;
      const velocityClose = e.velocityY < -500;
      const midpoint = (COLLAPSED_HEIGHT + EXPANDED_HEIGHT) / 2;

      let shouldExpand: boolean;
      if (velocityOpen) shouldExpand = true;
      else if (velocityClose) shouldExpand = false;
      else shouldExpand = endValue > midpoint;

      height.value = withSpring(
        shouldExpand ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT,
        SPRING
      );
      runOnJS(setExpandedJS)(shouldExpand);
    });

  // Tap gesture on the handle — toggles expand/collapse
  const tap = Gesture.Tap().onEnd(() => {
    runOnJS(setExpandedJS)(!expanded);
  });

  // Compose: allow either tap or pan on the handle
  const handleGesture = Gesture.Exclusive(pan, tap);

  const animatedStyle = useAnimatedStyle(() => ({ height: height.value }));

  // ── Collapsed week strip data ──────────────────────────────────────────
  const weekDates = useMemo(() => {
    const monday = parseIso(currentWeekStartDate);
    return DAY_LABELS.map((_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  }, [currentWeekStartDate]);

  const weekWorkoutByDay = useMemo(() => {
    const map: Record<number, WorkoutLite> = {};
    currentWeekWorkouts.forEach((w) => { map[w.day_number] = w; });
    return map;
  }, [currentWeekWorkouts]);

  // ── Expanded month grid data ───────────────────────────────────────────
  const [monthAnchor, setMonthAnchor] = useState<Date>(() =>
    parseIso(currentWeekStartDate)
  );
  useEffect(() => {
    setMonthAnchor(parseIso(currentWeekStartDate));
  }, [currentWeekStartDate]);

  const monthGrid = useMemo(() => buildMonthGrid(monthAnchor), [monthAnchor]);

  const workoutsByDate = useMemo(() => {
    const map: Record<string, WorkoutLite> = {};
    if (!planStartDate) return map;
    const planMonday = mondayOfWeek(parseIso(planStartDate));
    planWeeks.forEach((w) => {
      const weekMonday = new Date(planMonday);
      weekMonday.setDate(planMonday.getDate() + (w.week_number - 1) * 7);
      (w.workouts || []).forEach((wk) => {
        const d = new Date(weekMonday);
        d.setDate(weekMonday.getDate() + (wk.day_number - 1));
        map[toIso(d)] = wk;
      });
    });
    return map;
  }, [planWeeks, planStartDate]);

  const todayIso = toIso(new Date());
  const raceIso = raceDate || null;
  const derivedSelectedIso = useMemo(() => {
    const monday = parseIso(currentWeekStartDate);
    const d = new Date(monday);
    d.setDate(monday.getDate() + (selectedDayNumber - 1));
    return toIso(d);
  }, [currentWeekStartDate, selectedDayNumber]);

  // Local visual-only tap state so dates outside the plan's week range (which
  // the parent's goToDate refuses to navigate to) still get a highlight when
  // tapped. Cleared once the parent-derived selection catches up.
  const [tappedIso, setTappedIso] = useState<string | null>(null);
  useEffect(() => {
    if (tappedIso && tappedIso === derivedSelectedIso) setTappedIso(null);
  }, [derivedSelectedIso, tappedIso]);
  const selectedIso = tappedIso ?? derivedSelectedIso;

  const monthLabel = monthAnchor.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <Animated.View style={[styles.container, animatedStyle]}>
      {/* Always-mounted content; the animated height clips what's visible */}
      <View style={styles.content}>
        {/* Collapsed state: week strip is always rendered in the top band */}
        <View style={styles.weekStripContainer}>
          {DAY_LABELS.map((label, i) => {
            const dayNumber = i + 1;
            const isToday = dayNumber === todayDayNumber;
            const isSelected = dayNumber === selectedDayNumber;
            const dateNum = weekDates[i].getDate();
            const iso = toIso(weekDates[i]);
            const isRace = raceIso === iso;
            const workout = weekWorkoutByDay[dayNumber];
            const dotColor = workout ? typeColors[workout.type] || Colors.primary : null;
            const isCompleted = workout?.is_completed || false;

            return (
              <TouchableOpacity
                key={label}
                style={styles.dayCell}
                onPress={() => onDayPress(dayNumber)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dayLabel, isToday && styles.dayLabelToday, isRace && styles.dayLabelRace]}>
                  {isRace ? 'RACE' : label}
                </Text>
                <View
                  style={[
                    styles.dateCircle,
                    isToday && styles.dateCircleToday,
                    !isToday && isSelected && styles.dateCircleSelected,
                    isRace && styles.dateCircleRace,
                  ]}
                >
                  <Text
                    style={[styles.dateNumber, isToday && styles.dateNumberToday]}
                  >
                    {dateNum}
                  </Text>
                </View>
                <View style={styles.dotContainer}>
                  {isRace ? (
                    <Ionicons name="flag" size={10} color={Colors.error} />
                  ) : dotColor ? (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: dotColor },
                        isCompleted && styles.dotCompleted,
                      ]}
                    />
                  ) : (
                    <View style={styles.dotPlaceholder} />
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Divider between week strip and month grid — only shows when expanded */}
        <View style={styles.divider} />

        {/* Month grid — rendered always but clipped by the animated container.
            pointerEvents gate is critical: overflow:hidden only clips visuals
            in React Native; clipped views still receive taps, which would
            cause finger taps on the week strip to silently hit hidden month
            cells below. Block that unless the calendar is actually expanded. */}
        <View
          style={styles.monthContainer}
          pointerEvents={expanded ? 'auto' : 'none'}
        >
          <View style={styles.monthHeader}>
            <TouchableOpacity
              onPress={() => {
                const prev = new Date(monthAnchor);
                prev.setMonth(prev.getMonth() - 1);
                setMonthAnchor(prev);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
            >
              <Text style={styles.monthArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={styles.monthTitle}>{monthLabel}</Text>
            <TouchableOpacity
              onPress={() => {
                const next = new Date(monthAnchor);
                next.setMonth(next.getMonth() + 1);
                setMonthAnchor(next);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
            >
              <Text style={styles.monthArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.monthDowRow}>
            {DAY_LABELS.map((label) => (
              <Text key={label} style={styles.monthDowLabel}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.monthGrid}>
            {monthGrid.map((row, ri) => (
              <View key={ri} style={styles.monthRow}>
                {row.map((d) => {
                  const iso = toIso(d);
                  const inMonth = d.getMonth() === monthAnchor.getMonth();
                  const isToday = iso === todayIso;
                  const isSelected = iso === selectedIso;
                  const isRace = raceIso === iso;
                  const workout = workoutsByDate[iso];
                  const dotColor = workout
                    ? typeColors[workout.type] || Colors.primary
                    : null;
                  const isCompleted = workout?.is_completed || false;

                  return (
                    <TouchableOpacity
                      key={iso}
                      style={styles.monthCell}
                      activeOpacity={0.7}
                      onPress={() => {
                        setTappedIso(iso);
                        onDatePress?.(iso);
                      }}
                    >
                      <View
                        style={[
                          styles.monthDateCircle,
                          isToday && styles.dateCircleToday,
                          !isToday && isSelected && styles.dateCircleSelected,
                          isRace && styles.dateCircleRace,
                        ]}
                      >
                        <Text
                          style={[
                            styles.monthDateNumber,
                            !inMonth && styles.monthDateNumberOut,
                            isToday && styles.dateNumberToday,
                          ]}
                        >
                          {d.getDate()}
                        </Text>
                      </View>
                      <View style={styles.dotContainer}>
                        {isRace ? (
                          <Ionicons name="flag" size={10} color={Colors.error} />
                        ) : dotColor ? (
                          <View
                            style={[
                              styles.dot,
                              { backgroundColor: dotColor },
                              isCompleted && styles.dotCompleted,
                            ]}
                          />
                        ) : (
                          <View style={styles.dotPlaceholder} />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* Drag handle — gesture-driven, pinned to bottom */}
      <GestureDetector gesture={handleGesture}>
        <Animated.View style={styles.handleWrap}>
          <View style={styles.handleBar} />
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  content: {
    paddingHorizontal: 4,
    paddingTop: 6,
    paddingBottom: 38, // reserve for handle strip
  },

  // Week strip (collapsed band)
  weekStripContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  dayLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  dayLabelToday: {
    color: Colors.primary,
  },
  dateCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.transparent,
  },
  dateCircleToday: {
    backgroundColor: Colors.primary,
  },
  dateCircleSelected: {
    borderColor: Colors.primary,
  },
  dateCircleRace: {
    borderColor: Colors.error,
    borderWidth: 2,
  },
  dayLabelRace: {
    color: Colors.error,
  },
  dateNumber: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: FontWeight.bold,
  },
  dateNumberToday: {
    color: Colors.black,
  },
  dotContainer: {
    marginTop: 4,
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotCompleted: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: Colors.success,
    backgroundColor: Colors.success,
  },
  dotPlaceholder: {
    width: 6,
    height: 6,
  },

  // Divider
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: 8,
    marginVertical: 8,
  },

  // Month grid
  monthContainer: {
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  monthTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: FontWeight.black,
    letterSpacing: 1,
  },
  monthArrow: {
    color: Colors.primary,
    fontSize: 22,
    fontWeight: FontWeight.black,
    paddingHorizontal: 6,
  },
  monthDowRow: {
    flexDirection: 'row',
    marginTop: 2,
    marginBottom: 2,
  },
  monthDowLabel: {
    flex: 1,
    textAlign: 'center',
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1.2,
  },
  monthGrid: {
    gap: 2,
  },
  monthRow: {
    flexDirection: 'row',
  },
  monthCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 3,
    height: 48, // explicit: circle(30) + margin(4) + dot(6) + padding(6) + buffer
  },
  monthDateCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.transparent,
  },
  monthDateNumber: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: FontWeight.bold,
  },
  monthDateNumberOut: {
    color: Colors.textMuted,
    opacity: 0.45,
  },

  // Handle strip — full-width bottom band, visually distinct so users can
  // easily see where to grab. Large hit area prevents fiddly taps.
  handleWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceLight,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
  },
  handleBar: {
    width: 52,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.primary,
    opacity: 0.85,
  },
});
