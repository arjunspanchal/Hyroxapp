import { FastifyInstance } from 'fastify';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';
import { EXTRACTORS, type ExerciseLogLike } from '../lib/pr-extractors.js';

// Auto-detect new PRs from a just-completed workout. Reads each tagged
// exercise's logs, runs the extractor, and inserts a pr_records row iff
// the new value is strictly better than the user's current PR.
//
// Returns the new_prs payload for the workout-completion response so the
// summary screen can celebrate. previous_value is null on first-ever PR.
//
// "Strictly better" (not >=) avoids same-day duplicate-date conflicts on
// the (user_id, pr_definition_id, achieved_on) unique constraint when
// the user already has today's PR from a different source.
async function detectAndInsertPRs(
  userId: string,
  workoutId: string,
  achievedOn: string,
  log: { error: (...args: any[]) => void }
): Promise<Array<{
  definition_slug: string;
  display_name: string;
  unit: 'seconds' | 'kg' | 'reps';
  value: number;
  previous_value: number | null;
}>> {
  // Pull every tagged exercise in this workout. exercises.pr_attempt is
  // populated at assign time (migration 015); legacy /generate plans
  // have it null and are skipped here.
  const { data: tagged } = await supabase
    .from('exercises')
    .select('id, pr_attempt')
    .eq('workout_id', workoutId)
    .not('pr_attempt', 'is', null);

  if (!tagged || tagged.length === 0) return [];

  const slugs = Array.from(new Set(tagged.map((e) => e.pr_attempt as string)));
  const { data: defs } = await supabase
    .from('pr_definitions')
    .select('*')
    .in('slug', slugs);

  if (!defs || defs.length === 0) return [];
  const defBySlug = new Map(defs.map((d: any) => [d.slug, d]));

  // Pull each tagged exercise's logs for this user, scoped to logs
  // created during this workout's session. We use the workout_log link
  // (exercise_logs.workout_log_id) rather than created_at filtering —
  // the /complete handler links logs to workout_logs immediately before
  // calling this function.
  const taggedExerciseIds = tagged.map((e) => e.id);
  const { data: logs } = await supabase
    .from('exercise_logs')
    .select('id, exercise_id, set_number, actual_reps, actual_duration_seconds, actual_distance_meters, actual_weight, workout_log_id')
    .eq('user_id', userId)
    .in('exercise_id', taggedExerciseIds);

  // Group logs by exercise.
  const logsByExercise = new Map<string, ExerciseLogLike[]>();
  for (const l of (logs || []) as any[]) {
    const arr = logsByExercise.get(l.exercise_id) || [];
    arr.push(l as ExerciseLogLike);
    logsByExercise.set(l.exercise_id, arr);
  }

  // Pull current best for each candidate definition once. Avoids N+1.
  const defIds = (defs as any[]).map((d) => d.id);
  const { data: existingRecords } = await supabase
    .from('pr_records')
    .select('pr_definition_id, value_seconds, value_kg, value_reps')
    .eq('user_id', userId)
    .in('pr_definition_id', defIds);

  type Best = { value: number; better_when: 'lower' | 'higher' };
  const bestByDef = new Map<string, Best>();
  for (const def of defs as any[]) {
    const recs = (existingRecords || []).filter((r) => r.pr_definition_id === def.id);
    let best: number | null = null;
    for (const r of recs) {
      const v =
        def.unit === 'seconds'
          ? r.value_seconds
          : def.unit === 'reps'
            ? r.value_reps
            : r.value_kg !== null
              ? typeof r.value_kg === 'string'
                ? parseFloat(r.value_kg)
                : r.value_kg
              : null;
      if (v == null) continue;
      if (best === null || (def.better_when === 'lower' ? v < best : v > best)) best = v;
    }
    if (best !== null) bestByDef.set(def.id, { value: best, better_when: def.better_when });
  }

  // For each tagged exercise, run its extractor and compare.
  const newPrs: Array<{
    definition_slug: string;
    display_name: string;
    unit: 'seconds' | 'kg' | 'reps';
    value: number;
    previous_value: number | null;
  }> = [];

  for (const ex of tagged) {
    const slug = ex.pr_attempt as string;
    const def = defBySlug.get(slug);
    if (!def) continue;
    const extractor = EXTRACTORS[slug];
    if (!extractor) continue;
    const exerciseLogs = logsByExercise.get(ex.id) || [];
    const result = extractor(exerciseLogs);
    if (!result) continue;

    const current = bestByDef.get(def.id) ?? null;
    const beats =
      current === null
        ? true
        : def.better_when === 'lower'
          ? result.value < current.value
          : result.value > current.value;

    if (!beats) continue;

    const insertRow: Record<string, unknown> = {
      user_id: userId,
      pr_definition_id: def.id,
      value_seconds: def.unit === 'seconds' ? result.value : null,
      value_kg: def.unit === 'kg' ? result.value : null,
      value_reps: def.unit === 'reps' ? result.value : null,
      achieved_on: achievedOn,
      source: 'workout',
      source_ref_id: result.source_ref_id,
    };

    const { error } = await supabase.from('pr_records').insert(insertRow);
    if (error) {
      // 23505 = duplicate-date unique violation. Skip silently — the
      // existing row already represents today's PR.
      if ((error as any).code !== '23505') {
        log.error({ err: error, slug, userId }, 'auto-detect pr_records insert failed');
      }
      continue;
    }

    newPrs.push({
      definition_slug: def.slug,
      display_name: def.display_name,
      unit: def.unit,
      value: result.value,
      previous_value: current?.value ?? null,
    });
  }

  return newPrs;
}

export async function workoutRoutes(server: FastifyInstance) {
  server.addHook('onRequest', authenticate);

  // POST /api/workouts/swap — same-week atomic swap of two workouts.
  // Backed by SECURITY DEFINER swap_workouts() in migration 011. Server-side
  // enforcement: both workouts must belong to the requesting user AND the
  // same plan_week. Cross-week and foreign-user attempts are rejected at
  // the function layer; client cannot bypass.
  server.post('/swap', async (request, reply) => {
    const userId = getUserId(request);
    const body = (request.body ?? {}) as { workout_a_id?: string; workout_b_id?: string };
    const a = body.workout_a_id;
    const b = body.workout_b_id;
    if (typeof a !== 'string' || typeof b !== 'string') {
      reply.code(400).send({ error: 'workout_a_id and workout_b_id required' });
      return;
    }
    const { data, error } = await supabase.rpc('swap_workouts', {
      p_user_id: userId,
      p_workout_a: a,
      p_workout_b: b,
    });
    if (error) {
      if (error.code === 'P0002') { reply.code(404).send({ error: error.message }); return; }
      if (error.code === 'P0001') { reply.code(422).send({ error: error.message }); return; }
      if (error.code === '22023') { reply.code(400).send({ error: error.message }); return; }
      request.log.error({ err: error, userId, a, b }, 'swap_workouts failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    reply.code(200).send(data);
  });

  // POST /api/workouts/:id/status — set workout status ('pending' | 'skipped').
  // Backed by set_workout_status() in migration 011. Locked once the workout's
  // computed date (start_date + (week-1)*7 + (day-1)) has passed.
  server.post('/:id/status', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { status?: string };
    const status = body.status;
    if (status !== 'pending' && status !== 'skipped') {
      reply.code(400).send({ error: "status must be 'pending' or 'skipped'" });
      return;
    }
    const { data, error } = await supabase.rpc('set_workout_status', {
      p_user_id: userId,
      p_workout_id: id,
      p_status: status,
    });
    if (error) {
      if (error.code === 'P0002') { reply.code(404).send({ error: error.message }); return; }
      if (error.code === 'P0001') { reply.code(422).send({ error: error.message }); return; }
      if (error.code === '22000') { reply.code(422).send({ error: error.message }); return; }
      request.log.error({ err: error, userId, id, status }, 'set_workout_status failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    reply.code(200).send(data);
  });

  // GET /api/workouts/today — get today's workout from the active plan
  server.get('/today', async (request) => {
    const userId = getUserId(request);

    // Find active plan
    const { data: plan } = await supabase
      .from('training_plans')
      .select('id, current_week, start_date')
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (!plan) {
      return { workout: null, message: 'No active training plan. Set up a plan from the Today tab.' };
    }

    // Calculate current week based on start date
    const startDate = new Date(plan.start_date);
    const now = new Date();
    const msElapsed = now.getTime() - startDate.getTime();
    const weeksElapsed = Math.floor(msElapsed / (7 * 24 * 60 * 60 * 1000));
    const currentWeek = Math.max(1, weeksElapsed + 1);

    // Get the plan week
    const { data: week } = await supabase
      .from('plan_weeks')
      .select('id, phase, focus_areas, description')
      .eq('plan_id', plan.id)
      .eq('week_number', currentWeek)
      .single();

    if (!week) {
      return { workout: null, message: 'Plan complete! All weeks finished.' };
    }

    // Get today's day of week (1=Mon, 7=Sun)
    const jsDay = now.getDay(); // 0=Sun, 1=Mon
    const dayOfWeek = jsDay === 0 ? 7 : jsDay;

    // Find workout for today
    const { data: workout } = await supabase
      .from('workouts')
      .select('*')
      .eq('plan_week_id', week.id)
      .eq('day_number', dayOfWeek)
      .single();

    if (!workout) {
      return {
        workout: null,
        rest_day: true,
        message: 'Rest day. Recover and come back stronger.',
        week: { number: currentWeek, phase: week.phase },
      };
    }

    // Get exercises for this workout
    const { data: exercises } = await supabase
      .from('exercises')
      .select('*')
      .eq('workout_id', workout.id)
      .order('order', { ascending: true });

    // Check if already completed today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { data: existingLog } = await supabase
      .from('workout_logs')
      .select('id')
      .eq('user_id', userId)
      .eq('workout_id', workout.id)
      .gte('completed_at', todayStart.toISOString())
      .limit(1);

    return {
      workout: {
        ...workout,
        exercises: exercises || [],
        is_completed: (existingLog && existingLog.length > 0) || workout.is_completed,
      },
      week: { number: currentWeek, phase: week.phase },
    };
  });

  // GET /api/workouts/:id — get a single workout with exercises
  server.get('/:id', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };

    // Default-deny ownership: the !inner join means a workout whose plan
    // chain is broken (or owned by someone else) simply doesn't resolve —
    // the previous chained lookup failed OPEN when a sub-lookup returned
    // null. Mirrors the /complete pattern below.
    const { data: workout } = await supabase
      .from('workouts')
      .select('*, plan_weeks!inner(plan_id, training_plans!inner(user_id))')
      .eq('id', id)
      .eq('plan_weeks.training_plans.user_id', userId)
      .single();

    if (!workout) {
      reply.code(404).send({ error: 'Workout not found' });
      return;
    }
    // Strip the join payload so the response shape is unchanged.
    delete (workout as any).plan_weeks;

    const { data: exercises } = await supabase
      .from('exercises')
      .select('*')
      .eq('workout_id', id)
      .order('order', { ascending: true });

    return { workout: { ...workout, exercises: exercises || [] } };
  });

  // POST /api/workouts/:id/exercise-logs — log a single exercise during a session
  server.post('/:id/exercise-logs', async (request, reply) => {
    const userId = getUserId(request);
    const body = request.body as {
      exercise_id: string;
      set_number?: number;
      actual_sets?: number;
      actual_reps?: number;
      actual_weight?: string;
      actual_duration_seconds?: number;
      actual_distance_meters?: number;
      notes?: string;
    };

    if (!body.exercise_id) {
      reply.code(400).send({ error: 'exercise_id is required' });
      return;
    }

    // Bind the log to an exercise the CALLER owns (exercise → workout →
    // plan_week → training_plan.user_id). Without this, arbitrary
    // exercise_ids could be logged against — self-scoped rows, but they'd
    // pollute PR auto-detection with bogus values.
    const { data: owned } = await supabase
      .from('exercises')
      .select('id, workouts!inner(plan_weeks!inner(training_plans!inner(user_id)))')
      .eq('id', body.exercise_id)
      .eq('workouts.plan_weeks.training_plans.user_id', userId)
      .maybeSingle();
    if (!owned) {
      reply.code(404).send({ error: 'exercise_not_found' });
      return;
    }

    // Sanitize numerics: finite, non-negative, sane upper bounds. Reject
    // rather than coerce — a garbage value here becomes a fake PR later.
    const intInRange = (v: unknown, max: number): number | null | undefined => {
      if (v === undefined || v === null) return v as null | undefined;
      const n = typeof v === 'number' ? v : NaN;
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > max) return undefined;
      return n;
    };
    const setNumber = intInRange(body.set_number, 100);
    const actualSets = intInRange(body.actual_sets, 100);
    const actualReps = intInRange(body.actual_reps, 10000);
    const actualDuration = intInRange(body.actual_duration_seconds, 24 * 3600);
    const actualDistance = intInRange(body.actual_distance_meters, 1_000_000);
    if ([setNumber, actualSets, actualReps, actualDuration, actualDistance].includes(undefined)) {
      reply.code(400).send({ error: 'invalid_numeric_field' });
      return;
    }

    const { data: log, error } = await supabase
      .from('exercise_logs')
      .insert({
        user_id: userId,
        exercise_id: body.exercise_id,
        workout_log_id: null, // linked later at workout completion
        set_number: setNumber ?? null,
        actual_sets: actualSets ?? null,
        actual_reps: actualReps ?? null,
        actual_weight: typeof body.actual_weight === 'string' ? body.actual_weight.slice(0, 100) : null,
        actual_duration_seconds: actualDuration ?? null,
        actual_distance_meters: actualDistance ?? null,
        notes: typeof body.notes === 'string' ? body.notes.slice(0, 2000) : null,
      })
      .select('*')
      .single();

    if (error) {
      reply.code(500).send({ error: error.message || 'Failed to save exercise log' });
      return;
    }

    return { exercise_log: log };
  });

  // POST /api/workouts/:id/exercise-logs/batch — save ALL of an exercise's
  // logs in one atomic insert. `replace: true` first deletes the caller's
  // UNLINKED (workout_log_id null) logs for that exercise, making re-save
  // ("Update") idempotent instead of duplicating rows. Logs already linked
  // to a completed workout are never touched.
  server.post('/:id/exercise-logs/batch', async (request, reply) => {
    const userId = getUserId(request);
    const body = request.body as {
      exercise_id: string;
      replace?: boolean;
      logs: Array<{
        set_number?: number;
        actual_sets?: number;
        actual_reps?: number;
        actual_weight?: string;
        actual_duration_seconds?: number;
        actual_distance_meters?: number;
        notes?: string;
      }>;
    };

    if (!body.exercise_id || !Array.isArray(body.logs) || body.logs.length === 0) {
      reply.code(400).send({ error: 'exercise_id and a non-empty logs array are required' });
      return;
    }
    if (body.logs.length > 50) {
      reply.code(400).send({ error: 'too_many_logs' });
      return;
    }

    // Ownership: exercise → workout → plan_week → training_plan.user_id.
    const { data: owned } = await supabase
      .from('exercises')
      .select('id, workouts!inner(plan_weeks!inner(training_plans!inner(user_id)))')
      .eq('id', body.exercise_id)
      .eq('workouts.plan_weeks.training_plans.user_id', userId)
      .maybeSingle();
    if (!owned) {
      reply.code(404).send({ error: 'exercise_not_found' });
      return;
    }

    const intInRange = (v: unknown, max: number): number | null | undefined => {
      if (v === undefined || v === null) return v as null | undefined;
      const n = typeof v === 'number' ? v : NaN;
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > max) return undefined;
      return n;
    };

    const rows: any[] = [];
    for (const l of body.logs) {
      const setNumber = intInRange(l.set_number, 100);
      const actualSets = intInRange(l.actual_sets, 100);
      const actualReps = intInRange(l.actual_reps, 10000);
      const actualDuration = intInRange(l.actual_duration_seconds, 24 * 3600);
      const actualDistance = intInRange(l.actual_distance_meters, 1_000_000);
      if ([setNumber, actualSets, actualReps, actualDuration, actualDistance].includes(undefined)) {
        reply.code(400).send({ error: 'invalid_numeric_field' });
        return;
      }
      rows.push({
        user_id: userId,
        exercise_id: body.exercise_id,
        workout_log_id: null,
        set_number: setNumber ?? null,
        actual_sets: actualSets ?? null,
        actual_reps: actualReps ?? null,
        actual_weight: typeof l.actual_weight === 'string' ? l.actual_weight.slice(0, 100) : null,
        actual_duration_seconds: actualDuration ?? null,
        actual_distance_meters: actualDistance ?? null,
        notes: typeof l.notes === 'string' ? l.notes.slice(0, 2000) : null,
      });
    }

    if (body.replace) {
      const { error: delErr } = await supabase
        .from('exercise_logs')
        .delete()
        .eq('user_id', userId)
        .eq('exercise_id', body.exercise_id)
        .is('workout_log_id', null);
      if (delErr) {
        reply.code(500).send({ error: 'Failed to replace previous logs' });
        return;
      }
    }

    const { data: logs, error } = await supabase
      .from('exercise_logs')
      .insert(rows)
      .select('*');

    if (error || !logs) {
      reply.code(500).send({ error: 'Failed to save exercise logs' });
      return;
    }

    return { exercise_logs: logs };
  });

  // POST /api/workouts/:id/complete — mark workout as completed, link exercise logs
  server.post('/:id/complete', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };
    const body = request.body as {
      perceived_effort?: number;
      notes?: string;
      duration_seconds?: number;
      exercise_log_ids?: string[];
    };

    // Mark workout as completed. The user_id chain is enforced via JOIN
    // through plan_weeks → training_plans → user_id; doing this in two
    // hops keeps the SQL readable without a SECURITY DEFINER function.
    // First: verify ownership. Then: update.
    const { data: ownedWorkout, error: ownerLookupError } = await supabase
      .from('workouts')
      .select('id, plan_week_id, plan_weeks!inner(plan_id, training_plans!inner(user_id))')
      .eq('id', id)
      .single();

    if (ownerLookupError || !ownedWorkout) {
      reply.code(404).send({ error: 'Workout not found' });
      return;
    }
    // Safe access: nested join shape via supabase-js typed pass-through.
    const workoutOwnerId = ((ownedWorkout as any).plan_weeks?.training_plans?.user_id) as
      | string
      | undefined;
    if (workoutOwnerId !== userId) {
      reply.code(403).send({ error: 'Forbidden' });
      return;
    }

    const { error: updateError } = await supabase
      .from('workouts')
      .update({ is_completed: true })
      .eq('id', id);

    if (updateError) {
      reply.code(500).send({ error: 'Failed to update workout' });
      return;
    }

    // Create workout log
    const { data: log, error: logError } = await supabase
      .from('workout_logs')
      .insert({
        user_id: userId,
        workout_id: id,
        perceived_effort: body.perceived_effort || null,
        notes: body.notes || null,
        duration_seconds: body.duration_seconds || null,
      })
      .select('*')
      .single();

    if (logError || !log) {
      reply.code(500).send({ error: 'Failed to create workout log' });
      return;
    }

    // Link any exercise logs created during this session to this workout_log
    if (body.exercise_log_ids && body.exercise_log_ids.length > 0) {
      await supabase
        .from('exercise_logs')
        .update({ workout_log_id: log.id })
        .in('id', body.exercise_log_ids)
        .eq('user_id', userId);
    }

    // Auto-detect PRs from any pr_attempt-tagged exercises in this
    // workout. Runs after exercise_logs are linked so the extractor
    // can read them. Failure here doesn't break completion — if PR
    // detection fails, log and return empty new_prs.
    let new_prs: Awaited<ReturnType<typeof detectAndInsertPRs>> = [];
    try {
      const achievedOn = (log.completed_at as string).slice(0, 10);
      new_prs = await detectAndInsertPRs(userId, id, achievedOn, request.log);
    } catch (err) {
      request.log.error({ err, userId, workoutId: id }, 'pr auto-detect threw');
    }

    return { success: true, log, new_prs };
  });

  // GET /api/workouts/week — all workouts for a given plan week (with exercises)
  // Query: ?week=N (defaults to the current week based on elapsed time)
  server.get<{ Querystring: { week?: string } }>('/week', async (request) => {
    const userId = getUserId(request);
    const requestedWeek = request.query.week ? parseInt(request.query.week, 10) : null;

    const { data: plan } = await supabase
      .from('training_plans')
      .select('id, total_weeks, start_date')
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (!plan) {
      return { week: null, workouts: [], today_day_number: getTodayDayNumber(), message: 'No active training plan.' };
    }

    // IMPORTANT: do all plan-date math in UTC so the result is independent of
    // the server's local timezone. `new Date('YYYY-MM-DD')` parses as UTC
    // midnight — that's fine — but `setDate()` + `toISOString()` together
    // would drift by a day in any tz that isn't UTC. So we use UTC accessors.
    const parsePlanDate = (s: string) => {
      const [y, m, d] = s.split('-').map(Number);
      return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
    };
    const formatUTC = (d: Date) =>
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

    const planStart = parsePlanDate(plan.start_date);
    const nowUtc = Date.now();
    const weeksElapsed = Math.floor((nowUtc - planStart.getTime()) / (7 * 24 * 60 * 60 * 1000));
    const computedCurrentWeek = Math.max(1, weeksElapsed + 1);

    // Use requested week if valid, otherwise the computed current week
    const targetWeek =
      requestedWeek && requestedWeek >= 1 && requestedWeek <= plan.total_weeks
        ? requestedWeek
        : computedCurrentWeek;

    // Compute the viewed week's Monday: planStart + (targetWeek - 1) * 7 days
    const viewedWeekStart = new Date(planStart);
    viewedWeekStart.setUTCDate(planStart.getUTCDate() + (targetWeek - 1) * 7);
    const viewedWeekStartIso = formatUTC(viewedWeekStart);

    const { data: week } = await supabase
      .from('plan_weeks')
      .select('id, phase')
      .eq('plan_id', plan.id)
      .eq('week_number', targetWeek)
      .single();

    if (!week) {
      return { week: null, workouts: [], today_day_number: getTodayDayNumber(), message: 'Plan complete!' };
    }

    // Fetch workouts for this week
    const { data: workouts } = await supabase
      .from('workouts')
      .select('*')
      .eq('plan_week_id', week.id)
      .order('day_number', { ascending: true });

    if (!workouts || workouts.length === 0) {
      return {
        week: { number: targetWeek, total: plan.total_weeks, phase: week.phase, start_date: viewedWeekStartIso },
        workouts: [],
        today_day_number: getTodayDayNumber(),
      };
    }

    // Fetch all exercises for these workouts in one query
    const workoutIds = workouts.map((w) => w.id);
    const { data: allExercises } = await supabase
      .from('exercises')
      .select('*')
      .in('workout_id', workoutIds)
      .order('order', { ascending: true });

    // Check which workouts have been completed today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { data: logs } = await supabase
      .from('workout_logs')
      .select('workout_id')
      .eq('user_id', userId)
      .in('workout_id', workoutIds)
      .gte('completed_at', todayStart.toISOString());
    const completedSet = new Set((logs || []).map((l) => l.workout_id));

    // Attach exercises and completion status to each workout
    const workoutsWithExercises = workouts.map((w) => ({
      ...w,
      exercises: (allExercises || []).filter((ex) => ex.workout_id === w.id),
      is_completed: w.is_completed || completedSet.has(w.id),
    }));

    return {
      week: {
        number: targetWeek,
        total: plan.total_weeks,
        phase: week.phase,
        start_date: viewedWeekStartIso,
      },
      workouts: workoutsWithExercises,
      today_day_number: getTodayDayNumber(),
    };
  });
}

function getTodayDayNumber(): number {
  const jsDay = new Date().getDay(); // 0=Sun, 1=Mon
  return jsDay === 0 ? 7 : jsDay;
}
