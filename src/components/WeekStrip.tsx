import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';
import type { Workout } from '../types';

interface WeekStripProps {
  startDate: string; // ISO date of the Monday of this week (or plan start date if week 1)
  weekNumber: number;
  workouts: Pick<Workout, 'id' | 'day_number' | 'type' | 'is_completed'>[];
  todayDayNumber: number;
  selectedDayNumber: number;
  onDayPress: (dayNumber: number) => void;
}

const DAY_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const typeColors: Record<string, string> = {
  hybrid: Colors.primary,    // yellow
  run: Colors.success,       // green
  station: Colors.error,     // red
  recovery: Colors.textSecondary, // gray
};

export function WeekStrip({
  startDate,
  weekNumber,
  workouts,
  todayDayNumber,
  selectedDayNumber,
  onDayPress,
}: WeekStripProps) {
  // Compute date number for each day this week
  const dayDates = useMemo(() => {
    // Find the Monday of the current week in local time
    const today = new Date();
    const jsDay = today.getDay(); // 0=Sun, 1=Mon, ... 6=Sat
    const daysFromMonday = jsDay === 0 ? 6 : jsDay - 1;
    const monday = new Date(today);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - daysFromMonday);

    return DAY_LABELS.map((_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d.getDate();
    });
  }, [startDate, weekNumber]);

  const workoutByDay = useMemo(() => {
    const map: Record<number, Pick<Workout, 'id' | 'day_number' | 'type' | 'is_completed'>> = {};
    workouts.forEach((w) => { map[w.day_number] = w; });
    return map;
  }, [workouts]);

  return (
    <View style={styles.container}>
      {DAY_LABELS.map((label, i) => {
        const dayNumber = i + 1; // 1=Mon
        const isToday = dayNumber === todayDayNumber;
        const isSelected = dayNumber === selectedDayNumber;
        const dateNum = dayDates[i];
        const workout = workoutByDay[dayNumber];
        const dotColor = workout ? (typeColors[workout.type] || Colors.primary) : null;
        const isCompleted = workout?.is_completed || false;

        return (
          <TouchableOpacity
            key={label}
            style={styles.dayCell}
            onPress={() => onDayPress(dayNumber)}
            activeOpacity={0.7}
          >
            <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]}>{label}</Text>
            <View style={[
              styles.dateCircle,
              isToday && styles.dateCircleToday,
              !isToday && isSelected && styles.dateCircleSelected,
            ]}>
              <Text style={[
                styles.dateNumber,
                isToday && styles.dateNumberToday,
              ]}>
                {dateNum}
              </Text>
            </View>
            <View style={styles.dotContainer}>
              {dotColor ? (
                <View style={[styles.dot, { backgroundColor: dotColor }, isCompleted && styles.dotCompleted]} />
              ) : (
                <View style={styles.dotPlaceholder} />
              )}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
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
    marginBottom: 3,
  },
  dayLabelToday: {
    color: Colors.primary,
  },
  dateCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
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
  dateNumber: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: FontWeight.bold,
  },
  dateNumberToday: {
    color: Colors.black,
  },
  dotContainer: {
    marginTop: 3,
    height: 5,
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
});
