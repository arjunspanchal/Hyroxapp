import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Colors } from '../lib/constants';

interface Props {
  /** Values in plot order (oldest left → newest right). */
  values: number[];
  /** Pixel width. Default 60. */
  width?: number;
  /** Pixel height. Default 24. */
  height?: number;
  /** Stroke / dot color. Defaults to Colors.primary (lime). */
  color?: string;
  /**
   * "lower" — lower values plot higher (e.g. faster 5K is higher on chart).
   * "higher" — higher values plot higher. Default "higher".
   */
  betterWhen?: 'lower' | 'higher';
}

/**
 * Tiny inline sparkline rendered with pure React Native Views — no svg
 * dependency. Math: each pair of consecutive points becomes a thin
 * rectangle rotated to match the segment angle, positioned so its
 * center sits at the segment midpoint (RN's default rotate origin).
 *
 * For ≤1 point, renders nothing. For exactly 2 points, a single line.
 * The last point gets a slightly brighter dot to anchor "current."
 *
 * Y-axis is inverted per betterWhen:
 *   "lower" — min value plots at top (better = up)
 *   "higher" — max value plots at top (better = up)
 *
 * So in both cases, a rising trend means improving performance.
 */
export function SparkLine({
  values,
  width = 60,
  height = 24,
  color = Colors.primary,
  betterWhen = 'higher',
}: Props) {
  const segments = useMemo(() => {
    if (!values || values.length < 2) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const padX = 2;
    const padY = 3;
    const plotW = width - padX * 2;
    const plotH = height - padY * 2;

    // Normalize: 0 = top of plot, 1 = bottom of plot.
    // For "lower=better" we want low values at top → invert.
    // For "higher=better" we want high values at top → invert default.
    const normY = (v: number): number => {
      const t = (v - min) / range; // 0..1, low→0 high→1
      // We want better values at TOP. For lower=better, low value (t≈0) → top (0).
      // For higher=better, high value (t≈1) → top (0).
      const yFromTop = betterWhen === 'lower' ? t : 1 - t;
      return padY + yFromTop * plotH;
    };

    const points = values.map((v, i) => ({
      x: padX + (i / (values.length - 1)) * plotW,
      y: normY(v),
    }));

    const strokeWidth = 1.5;
    const segs: Array<{
      left: number;
      top: number;
      width: number;
      height: number;
      rotateRad: number;
    }> = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len <= 0) continue;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const angle = Math.atan2(dy, dx);
      segs.push({
        left: midX - len / 2,
        top: midY - strokeWidth / 2,
        width: len,
        height: strokeWidth,
        rotateRad: angle,
      });
    }

    return { segs, points, strokeWidth };
  }, [values, width, height, betterWhen]);

  if (!segments) {
    return <View style={[styles.container, { width, height }]} />;
  }

  const lastIdx = segments.points.length - 1;
  return (
    <View style={[styles.container, { width, height }]}>
      {segments.segs.map((s, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: s.left,
            top: s.top,
            width: s.width,
            height: s.height,
            backgroundColor: color,
            transform: [{ rotate: `${s.rotateRad}rad` }],
          }}
        />
      ))}
      {/* Last-point dot — anchors "current". */}
      <View
        style={{
          position: 'absolute',
          left: segments.points[lastIdx].x - 2.5,
          top: segments.points[lastIdx].y - 2.5,
          width: 5,
          height: 5,
          borderRadius: 2.5,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'relative' },
});
