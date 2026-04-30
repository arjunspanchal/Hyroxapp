import { FastifyInstance } from 'fastify';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';

export async function planRoutes(server: FastifyInstance) {
  // Auth on all plan routes
  server.addHook('onRequest', authenticate);

  // POST /api/plans/assign — assign a published plan to the user.
  // Source of truth for new plans. The legacy /generate route below stays
  // until PR 4 deletes the synthesis stack.
  server.post('/assign', async (request, reply) => {
    const userId = getUserId(request);
    const body = (request.body ?? {}) as { slug?: string; version?: number };
    const slug = body.slug;
    const version = body.version;
    if (typeof slug !== 'string' || !slug || !Number.isInteger(version) || (version as number) < 1) {
      reply.code(400).send({ error: 'slug (string) and version (integer >= 1) required' });
      return;
    }

    const { data, error } = await supabase.rpc('assign_published_plan', {
      p_user_id: userId,
      p_slug: slug,
      p_version: version,
    });

    if (error) {
      // Postgres SQLSTATE → HTTP mapping. See 008_assign_published_plan.sql.
      if (error.code === 'P0002') { reply.code(404).send({ error: error.message }); return; }
      if (error.code === 'P0001') { reply.code(409).send({ error: error.message }); return; }
      if (error.code === '22000') { reply.code(422).send({ error: error.message }); return; }
      request.log.error({ err: error, userId, slug, version }, 'assign_published_plan failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }

    if ((data as any)?.kind === 'conflict') {
      reply.code(409).send(data);
      return;
    }
    reply.code(200).send(data);
  });

  // PATCH /api/plans/active — re-anchor the active plan to a new race_date.
  // Recomputes start_date, current_week, current_phase from date math and
  // syncs profiles.race_date so the two surfaces stay consistent.
  // No client calls this in PR 3; PR 12's profile-edit screen wires it up.
  // Shipped here to keep the server-side cutover atomic with /assign.
  server.patch('/active', async (request, reply) => {
    const userId = getUserId(request);
    const body = (request.body ?? {}) as { race_date?: string };
    const race_date = body.race_date;
    if (typeof race_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(race_date)) {
      reply.code(400).send({ error: 'race_date (YYYY-MM-DD) required' });
      return;
    }

    const { data, error } = await supabase.rpc('rebase_active_plan', {
      p_user_id: userId,
      p_race_date: race_date,
    });

    if (error) {
      if (error.code === 'P0002') { reply.code(404).send({ error: error.message }); return; }
      if (error.code === '22000') { reply.code(422).send({ error: error.message }); return; }
      request.log.error({ err: error, userId, race_date }, 'rebase_active_plan failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    reply.code(200).send(data);
  });

  // GET /api/plans — get user's active plan
  server.get('/', async (request) => {
    const userId = getUserId(request);

    const { data: plan, error } = await supabase
      .from('training_plans')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (error || !plan) {
      return { plan: null };
    }

    // Get weeks for this plan
    const { data: weeks } = await supabase
      .from('plan_weeks')
      .select('*')
      .eq('plan_id', plan.id)
      .order('week_number', { ascending: true });

    if (!weeks || weeks.length === 0) {
      return { plan: { ...plan, weeks: [] } };
    }

    // Fetch all workouts for all weeks in one query (no exercises — light payload)
    const weekIds = weeks.map((w) => w.id);
    const { data: allWorkouts } = await supabase
      .from('workouts')
      .select('id, plan_week_id, day_number, title, type, intensity_zone, estimated_duration, is_completed')
      .in('plan_week_id', weekIds)
      .order('day_number', { ascending: true });

    // Check which workouts are completed (from workout_logs)
    const workoutIds = (allWorkouts || []).map((w) => w.id);
    const { data: logs } = workoutIds.length
      ? await supabase
          .from('workout_logs')
          .select('workout_id')
          .eq('user_id', userId)
          .in('workout_id', workoutIds)
      : { data: [] };
    const completedSet = new Set((logs || []).map((l) => l.workout_id));

    // Group workouts under their weeks
    const weeksWithWorkouts = weeks.map((w) => ({
      ...w,
      workouts: (allWorkouts || [])
        .filter((wk) => wk.plan_week_id === w.id)
        .map((wk) => ({
          ...wk,
          is_completed: wk.is_completed || completedSet.has(wk.id),
        })),
    }));

    return { plan: { ...plan, weeks: weeksWithWorkouts } };
  });

  // GET /api/plans/:id — get specific plan with full detail
  server.get('/:id', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };

    const { data: plan, error } = await supabase
      .from('training_plans')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !plan) {
      reply.code(404).send({ error: 'Plan not found' });
      return;
    }

    const { data: weeks } = await supabase
      .from('plan_weeks')
      .select('*')
      .eq('plan_id', plan.id)
      .order('week_number', { ascending: true });

    return { plan: { ...plan, weeks: weeks || [] } };
  });
}
