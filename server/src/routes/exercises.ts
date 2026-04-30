import { FastifyInstance } from 'fastify';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';

// Extract a leading numeric value from a free-text weight string.
// "6kg" → 6, "20kg+" → 20, "bodyweight" → null, "" → null
function parseWeightKg(weight: string | null): number | null {
  if (!weight) return null;
  const match = weight.trim().match(/^(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const value = parseFloat(match[1]);
  return isNaN(value) ? null : value;
}

export async function exerciseRoutes(server: FastifyInstance) {
  server.addHook('onRequest', authenticate);

  // GET /api/exercises/:id/history — last N logs for the SAME exercise type (by station or name)
  server.get('/:id/history', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };

    // Step 1: find the exercise's name + station
    const { data: exercise } = await supabase
      .from('exercises')
      .select('name, station')
      .eq('id', id)
      .single();

    if (!exercise) {
      reply.code(404).send({ error: 'Exercise not found' });
      return;
    }

    // Step 2: find all exercise rows with the same name/station signature
    // (Supabase can't do an OR with IS NULL cleanly in a single select, so split the query)
    let matchingExerciseIds: string[] = [];
    if (exercise.station) {
      const { data } = await supabase
        .from('exercises')
        .select('id')
        .eq('station', exercise.station)
        .neq('id', id);
      matchingExerciseIds = (data || []).map((e) => e.id);
    } else {
      const { data } = await supabase
        .from('exercises')
        .select('id')
        .is('station', null)
        .eq('name', exercise.name)
        .neq('id', id);
      matchingExerciseIds = (data || []).map((e) => e.id);
    }

    if (matchingExerciseIds.length === 0) {
      return { history: [], lastEntry: null };
    }

    // Step 3: find exercise_logs for this user across those exercise ids,
    // joined with workout_logs for the completed_at timestamp
    const { data: logs } = await supabase
      .from('exercise_logs')
      .select('*, workout_logs!inner(completed_at)')
      .eq('user_id', userId)
      .in('exercise_id', matchingExerciseIds)
      .order('created_at', { ascending: false })
      .limit(5);

    const history = (logs || []).map((log: any) => ({
      id: log.id,
      actual_reps: log.actual_reps,
      actual_weight: log.actual_weight,
      actual_duration_seconds: log.actual_duration_seconds,
      actual_distance_meters: log.actual_distance_meters,
      notes: log.notes,
      completed_at: log.workout_logs?.completed_at || log.created_at,
    }));

    return {
      history,
      lastEntry: history[0] || null,
    };
  });

  // GET /api/exercises/personal-bests — aggregated PBs per exercise type
  server.get('/personal-bests', async (request) => {
    const userId = getUserId(request);

    // Fetch all exercise_logs for the user joined with their exercise metadata
    const { data: logs } = await supabase
      .from('exercise_logs')
      .select(
        '*, exercises(name, station), workout_logs(completed_at)'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (!logs || logs.length === 0) {
      return { bests: [] };
    }

    // Group by (station ?? name) key in JS
    type Group = {
      station: string | null;
      name: string;
      best_reps: number | null;
      best_weight: string | null;
      best_weight_kg: number | null;
      best_duration_seconds: number | null;
      last_performed: string;
      workout_count: number;
      seen_workout_logs: Set<string>;
    };

    const groups = new Map<string, Group>();

    for (const log of logs as any[]) {
      const ex = log.exercises;
      if (!ex) continue;
      // Skip runs (no station + "Run" in name) — not comparable
      if (!ex.station && /run/i.test(ex.name)) continue;

      const key = ex.station || ex.name;
      const existing = groups.get(key);
      const logCompletedAt = log.workout_logs?.completed_at || log.created_at;
      const weightKg = parseWeightKg(log.actual_weight);

      if (!existing) {
        groups.set(key, {
          station: ex.station,
          name: ex.name,
          best_reps: log.actual_reps,
          best_weight: weightKg !== null ? log.actual_weight : null,
          best_weight_kg: weightKg,
          best_duration_seconds: log.actual_duration_seconds,
          last_performed: logCompletedAt,
          workout_count: 1,
          seen_workout_logs: new Set(
            log.workout_log_id ? [log.workout_log_id] : []
          ),
        });
      } else {
        // Update bests
        if (log.actual_reps !== null && (existing.best_reps === null || log.actual_reps > existing.best_reps)) {
          existing.best_reps = log.actual_reps;
        }
        if (weightKg !== null && (existing.best_weight_kg === null || weightKg > existing.best_weight_kg)) {
          existing.best_weight = log.actual_weight;
          existing.best_weight_kg = weightKg;
        }
        if (
          log.actual_duration_seconds !== null &&
          (existing.best_duration_seconds === null ||
            log.actual_duration_seconds < existing.best_duration_seconds)
        ) {
          existing.best_duration_seconds = log.actual_duration_seconds;
        }
        // Track distinct workouts
        if (log.workout_log_id) existing.seen_workout_logs.add(log.workout_log_id);
        // Keep the most recent last_performed
        if (new Date(logCompletedAt) > new Date(existing.last_performed)) {
          existing.last_performed = logCompletedAt;
        }
      }
    }

    const bests = Array.from(groups.values())
      .map((g) => ({
        station: g.station,
        name: g.name,
        best_reps: g.best_reps,
        best_weight: g.best_weight,
        best_duration_seconds: g.best_duration_seconds,
        last_performed: g.last_performed,
        workout_count: g.seen_workout_logs.size || 1,
      }))
      .sort((a, b) => b.workout_count - a.workout_count)
      .slice(0, 8);

    return { bests };
  });
}
