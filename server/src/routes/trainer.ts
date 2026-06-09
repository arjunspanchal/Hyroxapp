import { FastifyInstance } from 'fastify';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';

// ── Helpers ─────────────────────────────────────────────────────────────

const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 8;

function makeInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_CODE_ALPHABET[Math.floor(Math.random() * INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

async function getUserEmail(userId: string): Promise<string | null> {
  // The admin Auth API exposes auth.users.email. Service-role client
  // has the right permissions.
  const { data, error } = await supabase.auth.admin.getUserById(userId);
  if (error || !data?.user) return null;
  return data.user.email ?? null;
}

async function findUserByEmail(email: string): Promise<{ id: string; email: string } | null> {
  // listUsers returns pages of 1000. For a v1 launch with hundreds of
  // users, paging through is fine. At scale we'd add an email index
  // function or a Supabase RPC.
  // We page until we find a match or exhaust.
  const targetEmail = email.trim().toLowerCase();
  let page = 1;
  while (page < 50) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data) return null;
    const match = data.users.find((u) => (u.email ?? '').toLowerCase() === targetEmail);
    if (match) return { id: match.id, email: match.email ?? targetEmail };
    if (data.users.length < 1000) return null;
    page++;
  }
  return null;
}

/**
 * Resolve the effective user_id for a request that may use ?as_user_id=X.
 * Returns the requesting user's own id if no override, OR the target id
 * if the requesting user has an active trainer relationship.
 *
 * Throws via reply on permission failure.
 */
export async function resolveAsUserId(
  request: any,
  reply: any,
  requestingUserId: string,
  asUserId?: string | null
): Promise<string | null> {
  if (!asUserId || asUserId === requestingUserId) return requestingUserId;
  const { data, error } = await supabase
    .from('trainer_relationships')
    .select('id')
    .eq('trainer_id', requestingUserId)
    .eq('client_id', asUserId)
    .is('revoked_at', null)
    .maybeSingle();
  if (error || !data) {
    reply.code(403).send({ error: 'no_active_trainer_relationship' });
    return null;
  }
  return asUserId;
}

// ── Route registration ─────────────────────────────────────────────────

export async function trainerRoutes(server: FastifyInstance) {
  server.addHook('onRequest', authenticate);

  // GET /api/trainer/clients — active client roster for the calling trainer
  server.get('/clients', async (request, reply) => {
    const trainerId = getUserId(request);
    const { data: rels, error } = await supabase
      .from('trainer_relationships')
      .select('id, client_id, accepted_at, created_at')
      .eq('trainer_id', trainerId)
      .is('revoked_at', null)
      .order('accepted_at', { ascending: false });
    if (error) {
      request.log.error({ err: error, trainerId }, 'trainer clients query failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    if (!rels || rels.length === 0) return { clients: [] };

    // For each client, hydrate basic profile + race_date + plan progression.
    const clientIds = rels.map((r) => r.client_id);
    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, full_name, avatar_url, race_name, race_date, experience_level, division')
      .in('user_id', clientIds);
    const { data: plans } = await supabase
      .from('training_plans')
      .select('user_id, current_week, total_weeks, current_phase, start_date, race_date')
      .in('user_id', clientIds)
      .eq('status', 'active');

    const byClient: Record<string, any> = {};
    for (const r of rels) byClient[r.client_id] = { relationship_id: r.id, accepted_at: r.accepted_at };
    for (const p of profiles ?? []) {
      const slot = byClient[(p as any).user_id];
      if (slot) slot.profile = p;
    }
    for (const pl of plans ?? []) {
      const slot = byClient[(pl as any).user_id];
      if (slot) slot.plan = pl;
    }

    return {
      clients: clientIds.map((id) => ({
        client_id: id,
        ...byClient[id],
      })),
    };
  });

  // GET /api/trainer/clients/:id — drill into one client (read-only)
  server.get('/clients/:id', async (request, reply) => {
    const trainerId = getUserId(request);
    const { id: clientId } = request.params as { id: string };
    const target = await resolveAsUserId(request, reply, trainerId, clientId);
    if (!target) return;

    // Profile snapshot (basic + race details + fitness baseline)
    const { data: profile } = await supabase
      .from('profiles')
      .select('user_id, full_name, avatar_url, race_name, race_date, experience_level, division, days_per_week, training_day_indices, row_500m_seconds, wall_ball_unbroken, plank_hold_seconds')
      .eq('user_id', target)
      .single();
    // Active plan
    const { data: plan } = await supabase
      .from('training_plans')
      .select('id, current_week, total_weeks, current_phase, start_date, race_date')
      .eq('user_id', target)
      .eq('status', 'active')
      .maybeSingle();
    // Recent workout logs
    const { data: recentLogs } = await supabase
      .from('workout_logs')
      .select('id, workout_id, completed_at, perceived_effort, duration_seconds, notes')
      .eq('user_id', target)
      .order('completed_at', { ascending: false })
      .limit(8);
    // PR counts per category
    const { data: prs } = await supabase
      .from('pr_records')
      .select('pr_definition_id, value_seconds, value_kg, value_reps, achieved_on, source')
      .eq('user_id', target);

    return {
      client_id: target,
      profile: profile ?? null,
      plan: plan ?? null,
      recent_logs: recentLogs ?? [],
      pr_total: prs?.length ?? 0,
    };
  });

  // POST /api/trainer/invite — create a new invite
  // Body: { email: string }
  server.post('/invite', async (request, reply) => {
    const trainerId = getUserId(request);
    const body = (request.body ?? {}) as { email?: string };
    const email = (body.email ?? '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      reply.code(400).send({ error: 'invalid_email' });
      return;
    }

    // Prevent self-invite. Cheap: compare trainer's email to invite email.
    const trainerEmail = await getUserEmail(trainerId);
    if (trainerEmail && trainerEmail.toLowerCase() === email) {
      reply.code(400).send({ error: 'cannot_invite_self' });
      return;
    }

    // If a recipient with that email exists AND a relationship already
    // active, short-circuit with a friendly error so trainer doesn't
    // generate a useless code.
    const existing = await findUserByEmail(email);
    if (existing) {
      const { data: activeRel } = await supabase
        .from('trainer_relationships')
        .select('id')
        .eq('trainer_id', trainerId)
        .eq('client_id', existing.id)
        .is('revoked_at', null)
        .maybeSingle();
      if (activeRel) {
        reply.code(409).send({ error: 'already_active_relationship' });
        return;
      }
    }

    // Generate code, attempt insert. The partial-unique index on
    // (trainer_id, lower(email)) where status='pending' protects against
    // duplicate pending invites; we surface a clear error code.
    let attempts = 0;
    while (attempts < 5) {
      const code = makeInviteCode();
      const { data, error } = await supabase
        .from('trainer_invites')
        .insert({
          trainer_id: trainerId,
          email,
          invite_code: code,
          status: 'pending',
        })
        .select('*')
        .single();
      if (!error) {
        return {
          invite: data,
          share_text: `Your trainer wants to add you to their Hyrox roster on Arcus. Open the app and enter this code: ${code}`,
        };
      }
      if ((error as any).code === '23505') {
        if (String(error.message).includes('idx_one_pending_invite')) {
          // Duplicate pending invite to same email — surface gently.
          reply.code(409).send({ error: 'pending_invite_exists' });
          return;
        }
        // invite_code collision (very rare with 30^8 space); retry.
        attempts++;
        continue;
      }
      request.log.error({ err: error, trainerId, email }, 'invite insert failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    reply.code(500).send({ error: 'code_generation_exhausted' });
  });

  // GET /api/trainer/invitations-sent
  server.get('/invitations-sent', async (request, reply) => {
    const trainerId = getUserId(request);
    const { data, error } = await supabase
      .from('trainer_invites')
      .select('*')
      .eq('trainer_id', trainerId)
      .order('created_at', { ascending: false });
    if (error) {
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    return { invites: data ?? [] };
  });

  // GET /api/trainer/invitations-received
  // Returns pending invites where the calling user's email matches the
  // invite's email. Auth.users lookup via admin client.
  server.get('/invitations-received', async (request, reply) => {
    const userId = getUserId(request);
    const email = await getUserEmail(userId);
    if (!email) {
      reply.code(500).send({ error: 'user_email_missing' });
      return;
    }
    const { data, error } = await supabase
      .from('trainer_invites')
      .select('id, trainer_id, email, invite_code, status, expires_at, created_at')
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .ilike('email', email)
      .order('created_at', { ascending: false });
    if (error) {
      request.log.error({ err: error, userId }, 'invites-received query failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    // Hydrate trainer name for each invite.
    const trainerIds = Array.from(new Set((data ?? []).map((i: any) => i.trainer_id)));
    const trainerProfiles: Record<string, { full_name: string | null }> = {};
    if (trainerIds.length > 0) {
      const { data: tps } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', trainerIds);
      for (const t of tps ?? []) trainerProfiles[(t as any).user_id] = { full_name: (t as any).full_name };
    }
    return {
      invites: (data ?? []).map((inv: any) => ({
        ...inv,
        trainer_name: trainerProfiles[inv.trainer_id]?.full_name ?? null,
      })),
    };
  });

  // POST /api/trainer/invitations/:code/accept
  server.post('/invitations/:code/accept', async (request, reply) => {
    const userId = getUserId(request);
    const { code } = request.params as { code: string };
    const userEmail = await getUserEmail(userId);
    if (!userEmail) {
      reply.code(500).send({ error: 'user_email_missing' });
      return;
    }
    const { data: invite, error } = await supabase
      .from('trainer_invites')
      .select('*')
      .eq('invite_code', code.toUpperCase())
      .single();
    if (error || !invite) {
      reply.code(404).send({ error: 'invite_not_found' });
      return;
    }
    if (invite.status !== 'pending') {
      reply.code(409).send({ error: 'invite_not_pending', status: invite.status });
      return;
    }
    if (new Date(invite.expires_at).getTime() < Date.now()) {
      await supabase
        .from('trainer_invites')
        .update({ status: 'expired', responded_at: new Date().toISOString() })
        .eq('id', invite.id);
      reply.code(410).send({ error: 'invite_expired' });
      return;
    }
    if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
      reply.code(403).send({ error: 'email_mismatch' });
      return;
    }
    if (invite.trainer_id === userId) {
      reply.code(400).send({ error: 'cannot_accept_self_invite' });
      return;
    }

    // Insert relationship + mark invite accepted, in a single transaction
    // via a Postgres function would be ideal. For v1 we do them
    // sequentially with the understanding that an interruption between
    // the two writes is recoverable on next attempt.
    const { error: insErr } = await supabase
      .from('trainer_relationships')
      .insert({
        trainer_id: invite.trainer_id,
        client_id: userId,
      });
    if (insErr) {
      if ((insErr as any).code === '23505') {
        // Already an active relationship — mark invite accepted anyway.
        await supabase
          .from('trainer_invites')
          .update({ status: 'accepted', responded_at: new Date().toISOString() })
          .eq('id', invite.id);
        return { kind: 'already_active' };
      }
      request.log.error({ err: insErr }, 'trainer relationship insert failed');
      reply.code(500).send({ error: 'internal error' });
      return;
    }

    await supabase
      .from('trainer_invites')
      .update({ status: 'accepted', responded_at: new Date().toISOString() })
      .eq('id', invite.id);

    return { kind: 'accepted', trainer_id: invite.trainer_id };
  });

  // POST /api/trainer/invitations/:code/decline
  server.post('/invitations/:code/decline', async (request, reply) => {
    const userId = getUserId(request);
    const { code } = request.params as { code: string };
    const userEmail = await getUserEmail(userId);
    if (!userEmail) {
      reply.code(500).send({ error: 'user_email_missing' });
      return;
    }
    const { data: invite } = await supabase
      .from('trainer_invites')
      .select('*')
      .eq('invite_code', code.toUpperCase())
      .single();
    if (!invite) {
      reply.code(404).send({ error: 'invite_not_found' });
      return;
    }
    if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
      reply.code(403).send({ error: 'email_mismatch' });
      return;
    }
    await supabase
      .from('trainer_invites')
      .update({ status: 'declined', responded_at: new Date().toISOString() })
      .eq('id', invite.id);
    return { kind: 'declined' };
  });

  // DELETE /api/trainer/invitations/:id — trainer revokes their own pending invite
  server.delete('/invitations/:id', async (request, reply) => {
    const trainerId = getUserId(request);
    const { id } = request.params as { id: string };
    const { data: invite } = await supabase
      .from('trainer_invites')
      .select('*')
      .eq('id', id)
      .eq('trainer_id', trainerId)
      .single();
    if (!invite) {
      reply.code(404).send({ error: 'invite_not_found' });
      return;
    }
    await supabase
      .from('trainer_invites')
      .update({ status: 'revoked', responded_at: new Date().toISOString() })
      .eq('id', id);
    return { kind: 'revoked' };
  });

  // DELETE /api/trainer/relationships/:id — revoke an active relationship
  // (either side can revoke). Marks revoked_at + revoked_by.
  server.delete('/relationships/:id', async (request, reply) => {
    const userId = getUserId(request);
    const { id } = request.params as { id: string };
    const { data: rel } = await supabase
      .from('trainer_relationships')
      .select('*')
      .eq('id', id)
      .is('revoked_at', null)
      .maybeSingle();
    if (!rel) {
      reply.code(404).send({ error: 'relationship_not_found' });
      return;
    }
    if (rel.trainer_id !== userId && rel.client_id !== userId) {
      reply.code(403).send({ error: 'not_a_party_to_relationship' });
      return;
    }
    const revokedBy = rel.trainer_id === userId ? 'trainer' : 'client';
    const { error } = await supabase
      .from('trainer_relationships')
      .update({ revoked_at: new Date().toISOString(), revoked_by: revokedBy })
      .eq('id', id);
    if (error) {
      reply.code(500).send({ error: 'internal error' });
      return;
    }
    return { kind: 'revoked', by: revokedBy };
  });

  // GET /api/trainer/my-trainers — for clients to see who has access
  server.get('/my-trainers', async (request, reply) => {
    const userId = getUserId(request);
    const { data: rels } = await supabase
      .from('trainer_relationships')
      .select('id, trainer_id, accepted_at')
      .eq('client_id', userId)
      .is('revoked_at', null)
      .order('accepted_at', { ascending: false });
    if (!rels || rels.length === 0) return { trainers: [] };

    const trainerIds = rels.map((r) => r.trainer_id);
    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, full_name, avatar_url')
      .in('user_id', trainerIds);
    const byId: Record<string, { full_name: string | null; avatar_url: string | null }> = {};
    for (const p of profiles ?? []) {
      byId[(p as any).user_id] = {
        full_name: (p as any).full_name,
        avatar_url: (p as any).avatar_url,
      };
    }
    return {
      trainers: rels.map((r) => ({
        relationship_id: r.id,
        trainer_id: r.trainer_id,
        full_name: byId[r.trainer_id]?.full_name ?? null,
        avatar_url: byId[r.trainer_id]?.avatar_url ?? null,
        accepted_at: r.accepted_at,
      })),
    };
  });
}
