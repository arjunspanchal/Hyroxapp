import { FastifyInstance } from 'fastify';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';

interface DayVolume {
  day: string; // M, T, W, T, F, S, S
  count: number;
}

/**
 * Return the Monday of the week containing the given date, at 00:00 local time.
 */
function getMondayOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const jsDay = d.getDay(); // 0=Sun, 1=Mon
  const daysFromMonday = jsDay === 0 ? 6 : jsDay - 1;
  d.setDate(d.getDate() - daysFromMonday);
  return d;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export async function progressRoutes(server: FastifyInstance) {
  server.addHook('onRequest', authenticate);

  // GET /api/progress/stats — dashboard stats for the Progress screen
  server.get('/stats', async (request) => {
    const userId = getUserId(request);

    // ── Total workouts (all time)
    const { count: totalWorkouts } = await supabase
      .from('workout_logs')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    // ── Active plan (for streak calculation + this-week target)
    const { data: plan } = await supabase
      .from('training_plans')
      .select('id, start_date')
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    // ── This week boundaries
    const now = new Date();
    const mondayOfWeek = getMondayOfWeek(now);
    const sundayOfWeek = new Date(mondayOfWeek);
    sundayOfWeek.setDate(sundayOfWeek.getDate() + 7);

    // ── This week completed (workout_logs in the Mon-Sun window)
    const { count: thisWeekCompleted } = await supabase
      .from('workout_logs')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('completed_at', mondayOfWeek.toISOString())
      .lt('completed_at', sundayOfWeek.toISOString());

    // ── This week target (from the current plan week)
    let thisWeekTarget = 0;
    let currentWeekNumber = 0;
    if (plan) {
      const planStart = new Date(plan.start_date);
      const weeksElapsed = Math.floor(
        (now.getTime() - planStart.getTime()) / (7 * 24 * 60 * 60 * 1000)
      );
      currentWeekNumber = Math.max(1, weeksElapsed + 1);

      const { data: week } = await supabase
        .from('plan_weeks')
        .select('id')
        .eq('plan_id', plan.id)
        .eq('week_number', currentWeekNumber)
        .single();

      if (week) {
        const { count: targetCount } = await supabase
          .from('workouts')
          .select('*', { count: 'exact', head: true })
          .eq('plan_week_id', week.id);
        thisWeekTarget = targetCount || 0;
      }
    }

    // ── Weekly volume (Mon-Sun of current week)
    const weeklyVolume: DayVolume[] = [];
    const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

    const { data: weekLogs } = await supabase
      .from('workout_logs')
      .select('completed_at')
      .eq('user_id', userId)
      .gte('completed_at', mondayOfWeek.toISOString())
      .lt('completed_at', sundayOfWeek.toISOString());

    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(mondayOfWeek);
      dayDate.setDate(dayDate.getDate() + i);
      const dayEnd = new Date(dayDate);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const count = (weekLogs || []).filter((log) => {
        const logDate = new Date(log.completed_at);
        return isSameDay(logDate, dayDate);
      }).length;

      weeklyVolume.push({ day: dayLabels[i], count });
    }

    // ── Streaks
    // A day is "maintained" if: it had a completed workout, OR it was a scheduled rest day.
    // Streak ends on any day where a scheduled workout was missed.
    let currentStreak = 0;
    let longestStreak = 0;

    if (plan) {
      const planStart = new Date(plan.start_date);
      planStart.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Fetch all workouts in the plan, grouped by (week_number, day_number)
      const { data: allWeeks } = await supabase
        .from('plan_weeks')
        .select('id, week_number')
        .eq('plan_id', plan.id);

      const weekIdByNumber = new Map<number, string>();
      const weekNumberById = new Map<string, number>();
      (allWeeks || []).forEach((w) => {
        weekIdByNumber.set(w.week_number, w.id);
        weekNumberById.set(w.id, w.week_number);
      });

      const weekIds = (allWeeks || []).map((w) => w.id);
      const { data: allWorkouts } = await supabase
        .from('workouts')
        .select('id, plan_week_id, day_number')
        .in('plan_week_id', weekIds.length > 0 ? weekIds : ['00000000-0000-0000-0000-000000000000']);

      // Build a set of "week_number:day_number" strings for scheduled workouts
      const scheduledKeys = new Set<string>();
      const workoutIdToKey = new Map<string, string>();
      (allWorkouts || []).forEach((w) => {
        const weekNum = weekNumberById.get(w.plan_week_id);
        if (weekNum === undefined) return;
        const key = `${weekNum}:${w.day_number}`;
        scheduledKeys.add(key);
        workoutIdToKey.set(w.id, key);
      });

      // Fetch all completed workouts (logs) with their scheduled workout_id
      const { data: allLogs } = await supabase
        .from('workout_logs')
        .select('workout_id, completed_at')
        .eq('user_id', userId)
        .order('completed_at', { ascending: true });

      // Build a set of "weekNumber:dayNumber" for days that were completed
      const completedKeys = new Set<string>();
      (allLogs || []).forEach((log) => {
        if (!log.workout_id) return;
        const key = workoutIdToKey.get(log.workout_id);
        if (key) completedKeys.add(key);
      });

      // Walk through each day from plan start to today, determine if it was "maintained"
      const maintainedDays: boolean[] = [];
      const totalDays = Math.floor((today.getTime() - planStart.getTime()) / (24 * 60 * 60 * 1000)) + 1;

      for (let dayIdx = 0; dayIdx < totalDays; dayIdx++) {
        const weekNum = Math.floor(dayIdx / 7) + 1;
        const dayInWeek = (dayIdx % 7) + 1; // 1=Mon
        const key = `${weekNum}:${dayInWeek}`;

        if (!scheduledKeys.has(key)) {
          // Rest day — streak maintained
          maintainedDays.push(true);
        } else {
          // Scheduled workout — must have been completed
          maintainedDays.push(completedKeys.has(key));
        }
      }

      // Current streak: count backward from end while maintained
      for (let i = maintainedDays.length - 1; i >= 0; i--) {
        if (maintainedDays[i]) currentStreak++;
        else break;
      }

      // Longest streak: find the longest run
      let run = 0;
      for (const m of maintainedDays) {
        if (m) {
          run++;
          if (run > longestStreak) longestStreak = run;
        } else {
          run = 0;
        }
      }
    }

    return {
      totalWorkouts: totalWorkouts || 0,
      currentStreak,
      longestStreak,
      thisWeekCompleted: thisWeekCompleted || 0,
      thisWeekTarget,
      currentWeekNumber,
      weeklyVolume,
    };
  });

  // GET /api/progress/activities — list of completed workouts (most recent first)
  server.get('/activities', async (request) => {
    const userId = getUserId(request);

    const { data: logs } = await supabase
      .from('workout_logs')
      .select('id, workout_id, completed_at, duration_seconds, perceived_effort, notes')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false });

    const workoutIds = Array.from(
      new Set((logs || []).map((l) => l.workout_id).filter((id): id is string => !!id))
    );

    const workoutsById = new Map<
      string,
      { title: string | null; type: string | null; intensity_zone: string | null }
    >();
    if (workoutIds.length > 0) {
      const { data: workouts } = await supabase
        .from('workouts')
        .select('id, title, type, intensity_zone')
        .in('id', workoutIds);
      (workouts || []).forEach((w) => {
        workoutsById.set(w.id, {
          title: w.title,
          type: w.type,
          intensity_zone: w.intensity_zone,
        });
      });
    }

    const activities = (logs || []).map((log) => {
      const w = log.workout_id ? workoutsById.get(log.workout_id) : null;
      return {
        id: log.id,
        workout_id: log.workout_id,
        completed_at: log.completed_at,
        duration_seconds: log.duration_seconds,
        perceived_effort: log.perceived_effort,
        notes: log.notes,
        title: w?.title || 'Workout',
        type: w?.type || null,
        intensity_zone: w?.intensity_zone || null,
      };
    });

    return { activities };
  });
}
