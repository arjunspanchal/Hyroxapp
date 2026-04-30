import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../lib/constants';

interface TimerProps {
  initialSeconds: number;
  mode?: 'countdown' | 'stopwatch';
  onComplete?: () => void;
  label?: string;
}

export function Timer({
  initialSeconds,
  mode = 'countdown',
  onComplete,
  label,
}: TimerProps) {
  const [seconds, setSeconds] = useState(mode === 'countdown' ? initialSeconds : 0);
  const [isRunning, setIsRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isLow = mode === 'countdown' && seconds <= 10 && seconds > 0;

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        setSeconds((prev) => {
          if (mode === 'countdown') {
            if (prev <= 1) {
              clearTimer();
              setIsRunning(false);
              onComplete?.();
              return 0;
            }
            return prev - 1;
          }
          return prev + 1;
        });
      }, 1000);
    }
    return clearTimer;
  }, [isRunning, mode, onComplete, clearTimer]);

  const toggle = () => setIsRunning(!isRunning);

  const reset = () => {
    clearTimer();
    setIsRunning(false);
    setSeconds(mode === 'countdown' ? initialSeconds : 0);
  };

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const display = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}
      <Text style={[styles.time, isLow && styles.timeLow]}>{display}</Text>
      <View style={styles.controls}>
        <TouchableOpacity style={styles.playButton} onPress={toggle} activeOpacity={0.85}>
          <Ionicons
            name={isRunning ? 'pause' : 'play'}
            size={28}
            color={Colors.black}
          />
        </TouchableOpacity>
        <TouchableOpacity style={styles.resetButton} onPress={reset} activeOpacity={0.85}>
          <Ionicons name="refresh" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    borderTopWidth: 3,
    borderTopColor: Colors.primary,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.extrabold,
    textTransform: 'uppercase',
    letterSpacing: 3,
    marginBottom: Spacing.md,
  },
  time: {
    color: Colors.primary,
    fontSize: 64,
    fontWeight: FontWeight.regular,
    fontVariant: ['tabular-nums'],
    letterSpacing: 4,
  },
  timeLow: {
    color: Colors.error,
  },
  controls: {
    flexDirection: 'row',
    gap: Spacing.lg,
    marginTop: Spacing.lg,
  },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.transparent,
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
