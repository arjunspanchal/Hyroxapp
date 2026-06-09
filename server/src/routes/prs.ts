import { FastifyInstance } from 'fastify';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';

// ── Domain types ────────────────────────────────────────────────────────
type Unit = 'seconds' | 'kg' | 'reps';
type BetterWhen = 'lower' | 'higher';
type Source = 'manual' | 'workout' | 'race';

interface PRDefinitionRow {
  id: string;
  slug: string;
  category: 'running' | 'station' | 'strength';
  display_name: string;
  unit: Unit;
  better_when: BetterWhen;
  sort_order: number;
}

interface PRRecordRow {
  id: string;
  user_id: string;
  pr_definition_id: string;
  value_seconds: number | null;
  value_kg: string | number | null; // numeric returns as string from PG
  value_reps: number | null;
  achieved_on: string;
  source: Source;
  source_ref_id: string | null;
  notes: string | null;
  created_at: string;
}

// Pick the populated value column based on the definition's unit. Numeric
// (value_kg) comes back as a string from the supabase-js client; coerce.
export function valueOf(record: PRRecordRow, unit: Unit): number {
  if (unit === 'seconds') return record.value_seconds ?? 0;
  if (unit === 'reps') return record.value_reps ?? 0;
  // unit === 'kg'
  const v = record.value_kg;
  if (v === null) return 0;
  return typeof v === 'string' ? parseFloat(v) : v;
}

// Compare two values per better_when. Returns true if `a` is strictly
// better than `b`. Used for current-record promotion and auto-detect.
export function isBetter(a: number, b: number, better: BetterWhen): boolean {
  return better === 'lower' ? a < b : a > b;
}

// Map a numeric value into the right column payload for an INSERT.
function valueColumns(value: number, unit: Unit): Record<string, number | null> {
  return {
    value_seconds: unit === 'seconds' ? value : null,
    value_kg: unit === 'kg' ? value : null,
    value_reps: unit === 'reps' ? value : null,
  };
}

// Shape a record row for the API response.
function shapeRecord(record: PRRecordRow, unit: Unit) {
  return {
    id: record.id,
    value: valueOf(record, unit),
    achieved_on: record.achieved_on,
    source: record.source,
    source_ref_id: record.source_ref_id,
    notes: record.notes,
    created_at: record.created_at,
  };
}

export async function prRoutes(server: FastifyInstance) {
  server.addHook('onRequest', authenticate);

  // GET /api/prs — library overview, grouped by category.
  // current = best record per better_when. history_count = total records.
  // Uses two queries (definitions, then records) and groups in JS — 16
  // definitions and a bounded record count make this trivial.
  server.get('/', async (request, reply) => {
    const userId = getUserId(request);

    const { data: defs, error: defErr } = await supabase
      .from('pr_definitions')
      .select('*')
      .order('sort_order', { ascending: true });
    if (defErr || !defs) {
      request.log.error({ err: defErr, userId }, 'pr_definitions load failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }

    const { data: records, error: recErr } = await supabase
      .from('pr_records')
      .select('*')
      .eq('user_id', userId);
    if (recErr) {
      request.log.error({ err: recErr, userId }, 'pr_records load failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }

    const byDef = new Map<string, PRRecordRow[]>();
    for (const r of (records || []) as PRRecordRow[]) {
      const arr = byDef.get(r.pr_definition_id) || [];
      arr.push(r);
      byDef.set(r.pr_definition_id, arr);
    }

    const categories: Record<string, any[]> = { running: [], station: [], strength: [] };
    for (const d of defs as PRDefinitionRow[]) {
      const list = byDef.get(d.id) || [];
      let best: PRRecordRow | null = null;
      for (const r of list) {
        if (!best || isBetter(valueOf(r, d.unit), valueOf(best, d.unit), d.better_when)) {
          best = r;
        }
      }
      // `recent`: last N (cap 10) records by achieved_on desc, used by
      // the client to draw inline sparklines on the category detail
      // screen. We send them oldest→newest so the client can plot
      // left-to-right without re-sorting.
      const sortedDesc = [...list].sort((a, b) => {
        if (a.achieved_on > b.achieved_on) return -1;
        if (a.achieved_on < b.achieved_on) return 1;
        if (a.created_at > b.created_at) return -1;
        if (a.created_at < b.created_at) return 1;
        return 0;
      });
      const recent = sortedDesc.slice(0, 10).reverse().map((r) => ({
        value: valueOf(r, d.unit),
        achieved_on: r.achieved_on,
        source: r.source,
      }));

      categories[d.category].push({
        slug: d.slug,
        display_name: d.display_name,
        unit: d.unit,
        better_when: d.better_when,
        current: best
          ? { value: valueOf(best, d.unit), achieved_on: best.achieved_on, source: best.source }
          : null,
        history_count: list.length,
        recent,
      });
    }

    return {
      categories: [
        { category: 'running', definitions: categories.running },
        { category: 'station', definitions: categories.station },
        { category: 'strength', definitions: categories.strength },
      ],
    };
  });

  // GET /api/prs/:slug — full history for one definition.
  server.get('/:slug', async (request, reply) => {
    const userId = getUserId(request);
    const { slug } = request.params as { slug: string };

    const { data: def } = await supabase
      .from('pr_definitions')
      .select('*')
      .eq('slug', slug)
      .single();
    if (!def) {
      reply.code(404).send({ error: 'pr_definition not found', slug });
      return;
    }
    const definition = def as PRDefinitionRow;

    const { data: records, error } = await supabase
      .from('pr_records')
      .select('*')
      .eq('user_id', userId)
      .eq('pr_definition_id', definition.id)
      .order('achieved_on', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) {
      request.log.error({ err: error, userId, slug }, 'history load failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }

    const list = (records || []) as PRRecordRow[];
    let bestId: string | null = null;
    let bestVal = 0;
    for (const r of list) {
      const v = valueOf(r, definition.unit);
      if (bestId === null || isBetter(v, bestVal, definition.better_when)) {
        bestId = r.id;
        bestVal = v;
      }
    }

    return {
      definition: {
        slug: definition.slug,
        display_name: definition.display_name,
        unit: definition.unit,
        better_when: definition.better_when,
      },
      records: list.map((r) => ({
        ...shapeRecord(r, definition.unit),
        is_current: r.id === bestId,
      })),
    };
  });

  // POST /api/prs — manual entry.
  // Body: { definition_slug, value, achieved_on, notes? }
  // Server picks the right value column based on the definition's unit.
  // Worse-than-current is NOT blocked here — that's a client-side confirm.
  // race source closed in v1: 400 if attempted.
  server.post('/', async (request, reply) => {
    const userId = getUserId(request);
    const body = (request.body ?? {}) as {
      definition_slug?: string;
      value?: number;
      achieved_on?: string;
      notes?: string | null;
      source?: string;
    };

    if (typeof body.definition_slug !== 'string' || !body.definition_slug) {
      reply.code(400).send({ error: 'definition_slug required' });
      return;
    }
    if (typeof body.value !== 'number' || !Number.isFinite(body.value) || body.value <= 0) {
      reply.code(400).send({ error: 'value must be a positive number' });
      return;
    }
    if (typeof body.achieved_on !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.achieved_on)) {
      reply.code(400).send({ error: 'achieved_on must be YYYY-MM-DD' });
      return;
    }
    if (body.source === 'race') {
      reply.code(400).send({ error: 'race_source_not_supported' });
      return;
    }

    const { data: def } = await supabase
      .from('pr_definitions')
      .select('*')
      .eq('slug', body.definition_slug)
      .single();
    if (!def) {
      reply.code(400).send({ error: 'unknown definition_slug', slug: body.definition_slug });
      return;
    }
    const definition = def as PRDefinitionRow;

    const insertRow = {
      user_id: userId,
      pr_definition_id: definition.id,
      ...valueColumns(body.value, definition.unit),
      achieved_on: body.achieved_on,
      source: 'manual' as const,
      source_ref_id: null,
      notes: body.notes ?? null,
    };

    const { data: row, error } = await supabase
      .from('pr_records')
      .insert(insertRow)
      .select('*')
      .single();
    if (error) {
      // 23505 = unique_violation (user_id, pr_definition_id, achieved_on)
      if ((error as any).code === '23505') {
        const { data: existing } = await supabase
          .from('pr_records')
          .select('id')
          .eq('user_id', userId)
          .eq('pr_definition_id', definition.id)
          .eq('achieved_on', body.achieved_on)
          .single();
        reply.code(409).send({
          error: 'duplicate_date',
          existing_id: existing?.id ?? null,
        });
        return;
      }
      request.log.error({ err: error, userId }, 'pr_records insert failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }

    reply.code(201).send({ record: shapeRecord(row as PRRecordRow, definition.unit) });
  });

  // PATCH /api/prs/:id — edit a manual record. Server enforces
  // source='manual'; workout/race-sourced rows return 403.
  server.patch('/:id', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as {
      value?: number;
      achieved_on?: string;
      notes?: string | null;
    };

    const { data: existing } = await supabase
      .from('pr_records')
      .select('*, pr_definitions(*)')
      .eq('id', id)
      .eq('user_id', userId)
      .single();
    if (!existing) {
      reply.code(404).send({ error: 'pr_record not found' });
      return;
    }
    const record = existing as PRRecordRow & { pr_definitions: PRDefinitionRow };
    if (record.source !== 'manual') {
      reply.code(403).send({ error: 'edit_forbidden', source: record.source });
      return;
    }

    const update: Record<string, unknown> = {};
    if (body.value !== undefined) {
      if (typeof body.value !== 'number' || !Number.isFinite(body.value) || body.value <= 0) {
        reply.code(400).send({ error: 'value must be a positive number' });
        return;
      }
      Object.assign(update, valueColumns(body.value, record.pr_definitions.unit));
    }
    if (body.achieved_on !== undefined) {
      if (typeof body.achieved_on !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.achieved_on)) {
        reply.code(400).send({ error: 'achieved_on must be YYYY-MM-DD' });
        return;
      }
      update.achieved_on = body.achieved_on;
    }
    if (body.notes !== undefined) {
      update.notes = body.notes;
    }
    if (Object.keys(update).length === 0) {
      reply.code(400).send({ error: 'no fields to update' });
      return;
    }

    const { data: updated, error } = await supabase
      .from('pr_records')
      .update(update)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) {
      if ((error as any).code === '23505') {
        reply.code(409).send({ error: 'duplicate_date' });
        return;
      }
      request.log.error({ err: error, userId, id }, 'pr_records update failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }

    reply.code(200).send({
      record: shapeRecord(updated as PRRecordRow, record.pr_definitions.unit),
    });
  });

  // DELETE /api/prs/:id — delete any record (manual or workout-sourced).
  // The "next-best auto-promotes" semantics is implicit: GET /api/prs
  // recomputes current at read time, so no explicit promotion is needed.
  server.delete('/:id', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };

    const { data: existing } = await supabase
      .from('pr_records')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .single();
    if (!existing) {
      reply.code(404).send({ error: 'pr_record not found' });
      return;
    }

    const { error } = await supabase
      .from('pr_records')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) {
      request.log.error({ err: error, userId, id }, 'pr_records delete failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    reply.code(204).send();
  });
}
