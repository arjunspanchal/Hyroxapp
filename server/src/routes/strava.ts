import { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';

// ── Strava config ─────────────────────────────────────────────────────────
// Client ID is public; the secret is server-only (Railway env). The redirect
// URI must match the "Authorization Callback Domain" registered on Strava.
// No hard-coded fallback — 230152 was the shared Aeros app; Arcus uses its
// own dedicated app, so both id + secret come from Railway env.
const CLIENT_ID = process.env.STRAVA_CLIENT_ID || '';
const CLIENT_SECRET = process.env.STRAVA_CLIENT_SECRET || '';
const REDIRECT_URI =
  process.env.STRAVA_REDIRECT_URI ||
  'https://arcus-api-production-afd3.up.railway.app/api/strava/callback';
// Deep link back into the app after the callback completes. Must map to
// app/strava-callback.tsx (expo-router route /strava-callback).
const APP_DEEP_LINK = process.env.APP_DEEP_LINK || 'arcus://strava-callback';
// HMAC secret for the OAuth `state` token. Prefer a dedicated
// STRAVA_STATE_SECRET; fall back to the (high-entropy) service key so the
// deployed instance keeps working until that env is added. NEVER fall back
// to a guessable literal — a forgeable state would let an attacker bind
// their Strava account to an arbitrary user id. If neither env exists, a
// random per-boot secret is used (states just won't survive restarts).
const STATE_SECRET =
  process.env.STRAVA_STATE_SECRET ||
  process.env.SUPABASE_SERVICE_KEY ||
  crypto.randomBytes(32).toString('hex');

const STRAVA_OAUTH = 'https://www.strava.com/oauth/token';
const STRAVA_AUTHORIZE = 'https://www.strava.com/oauth/authorize';
const STRAVA_API = 'https://www.strava.com/api/v3';
// Read activities + write (post manual Hyrox sessions).
const SCOPES = 'activity:read_all,activity:write';

// ── state token (signed, short-lived) ───────────────────────────────────────
function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}
function signState(userId: string): string {
  const payload = b64url(JSON.stringify({ uid: userId, exp: Date.now() + 10 * 60 * 1000 }));
  const sig = b64url(crypto.createHmac('sha256', STATE_SECRET).update(payload).digest());
  return `${payload}.${sig}`;
}
function verifyState(state: string | undefined): string | null {
  if (!state || !state.includes('.')) return null;
  const [payload, sig] = state.split('.');
  const expected = b64url(crypto.createHmac('sha256', STATE_SECRET).update(payload).digest());
  // timingSafeEqual THROWS on length mismatch, and `sig` is attacker-supplied
  // on the public /callback — guard the length first or a short sig crashes
  // the request pre-auth.
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!uid || typeof exp !== 'number' || exp < Date.now()) return null;
    return uid as string;
  } catch {
    return null;
  }
}

// ── token helpers ───────────────────────────────────────────────────────────
interface Connection {
  user_id: string;
  strava_athlete_id: number;
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scope: string | null;
  athlete_firstname: string | null;
  athlete_lastname: string | null;
}

async function getConnection(userId: string): Promise<Connection | null> {
  const { data } = await supabase
    .from('strava_connections')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  return (data as Connection) ?? null;
}

// Single-flight guard: Strava ROTATES the refresh_token on every refresh, so
// two concurrent refreshes for the same user would have the second one use an
// already-invalidated token — 502s now and a possibly-stale stored token that
// forces the athlete to reconnect. Serialize per user; concurrent callers
// share the in-flight promise.
const refreshInFlight = new Map<string, Promise<string | null>>();

/** Returns a non-expired access token, refreshing via Strava if needed. */
async function freshAccessToken(conn: Connection): Promise<string | null> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (conn.expires_at > nowSec + 60) return conn.access_token;

  const existing = refreshInFlight.get(conn.user_id);
  if (existing) return existing;

  const p = (async (): Promise<string | null> => {
    // Re-read the row: another instance/request may have already refreshed.
    const latest = await getConnection(conn.user_id);
    if (!latest) return null;
    if (latest.expires_at > Math.floor(Date.now() / 1000) + 60) return latest.access_token;

    const res = await fetch(STRAVA_OAUTH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: latest.refresh_token,
      }),
    });
    if (!res.ok) return null;
    const t = (await res.json()) as any;
    await supabase
      .from('strava_connections')
      .update({
        access_token: t.access_token,
        refresh_token: t.refresh_token,
        expires_at: t.expires_at,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', conn.user_id);
    return t.access_token as string;
  })().finally(() => refreshInFlight.delete(conn.user_id));

  refreshInFlight.set(conn.user_id, p);
  return p;
}

export async function stravaRoutes(server: FastifyInstance) {
  // ── 1. Build the authorize URL (app opens this in a browser) ──────────────
  server.get('/connect-url', { preHandler: authenticate }, async (request, reply) => {
    const userId = getUserId(request);
    if (!CLIENT_ID || !CLIENT_SECRET) {
      return reply.code(500).send({ error: 'strava_not_configured' });
    }
    const url =
      `${STRAVA_AUTHORIZE}?client_id=${encodeURIComponent(CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
      `&response_type=code&approval_prompt=auto` +
      `&scope=${encodeURIComponent(SCOPES)}` +
      `&state=${encodeURIComponent(signState(userId))}`;
    return reply.send({ url });
  });

  // ── 2. OAuth callback (Strava → here). No auth header; trust the state. ────
  server.get('/callback', async (request, reply) => {
    const { code, state, error } = (request.query as any) ?? {};
    const fail = (reason: string) =>
      reply.redirect(`${APP_DEEP_LINK}?status=error&reason=${encodeURIComponent(reason)}`);

    if (error) return fail(String(error));
    const userId = verifyState(state);
    if (!userId) return fail('bad_state');
    if (!code) return fail('no_code');
    if (!CLIENT_SECRET) return fail('server_not_configured');

    const res = await fetch(STRAVA_OAUTH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        code: String(code),
        grant_type: 'authorization_code',
      }),
    });
    if (!res.ok) return fail('token_exchange_failed');
    const t = (await res.json()) as any;

    const { error: upsertErr } = await supabase.from('strava_connections').upsert(
      {
        user_id: userId,
        strava_athlete_id: t.athlete?.id ?? 0,
        access_token: t.access_token,
        refresh_token: t.refresh_token,
        expires_at: t.expires_at,
        scope: Array.isArray(t.scope) ? t.scope.join(',') : (t.scope ?? SCOPES),
        athlete_firstname: t.athlete?.firstname ?? null,
        athlete_lastname: t.athlete?.lastname ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (upsertErr) return fail('store_failed');
    return reply.redirect(`${APP_DEEP_LINK}?status=connected`);
  });

  // ── 3. Connection status (sanitized — never returns tokens) ───────────────
  server.get('/status', { preHandler: authenticate }, async (request, reply) => {
    const conn = await getConnection(getUserId(request));
    if (!conn) return reply.send({ connected: false });
    return reply.send({
      connected: true,
      athlete: { firstname: conn.athlete_firstname, lastname: conn.athlete_lastname },
      scope: conn.scope,
    });
  });

  // ── 4. Disconnect (revoke on Strava + delete local) ───────────────────────
  server.delete('/disconnect', { preHandler: authenticate }, async (request, reply) => {
    const userId = getUserId(request);
    const conn = await getConnection(userId);
    if (conn) {
      const token = await freshAccessToken(conn);
      if (token) {
        await fetch('https://www.strava.com/oauth/deauthorize', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
      await supabase.from('strava_connections').delete().eq('user_id', userId);
    }
    return reply.send({ ok: true });
  });

  // ── 5. Import: recent runs (for marking plan run-days covered) ────────────
  server.get('/activities', { preHandler: authenticate }, async (request, reply) => {
    const conn = await getConnection(getUserId(request));
    if (!conn) return reply.code(409).send({ error: 'not_connected' });
    const token = await freshAccessToken(conn);
    if (!token) return reply.code(502).send({ error: 'token_refresh_failed' });

    const perPage = Math.max(1, Math.min(parseInt((request.query as any)?.per_page ?? '30', 10) || 30, 100));
    const res = await fetch(`${STRAVA_API}/athlete/activities?per_page=${perPage}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return reply.code(502).send({ error: 'strava_fetch_failed' });
    const acts = (await res.json()) as any[];
    const runs = acts
      .filter((a) => a.type === 'Run' || a.sport_type === 'Run' || a.sport_type === 'TrailRun')
      .map((a) => ({
        id: a.id,
        name: a.name,
        distance_meters: Math.round(a.distance ?? 0),
        moving_time_seconds: a.moving_time ?? 0,
        start_date: a.start_date, // ISO UTC
        start_date_local: a.start_date_local,
        average_heartrate: a.average_heartrate ?? null,
      }));
    return reply.send({ runs });
  });

  // ── 6. Post: push an Arcus session to the user's Strava feed ──────────────
  server.post('/post-workout', { preHandler: authenticate }, async (request, reply) => {
    const conn = await getConnection(getUserId(request));
    if (!conn) return reply.code(409).send({ error: 'not_connected' });
    const token = await freshAccessToken(conn);
    if (!token) return reply.code(502).send({ error: 'token_refresh_failed' });

    const body = (request.body as any) ?? {};
    const name: string = body.name || 'Arcus · Hyrox session';
    const description: string = body.description || '';
    const elapsed: number = parseInt(body.elapsed_seconds, 10) || 0;
    const startLocal: string = body.start_date_local || new Date().toISOString();
    if (elapsed <= 0) return reply.code(400).send({ error: 'invalid_elapsed' });

    const res = await fetch(`${STRAVA_API}/activities`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        name,
        sport_type: 'Workout',
        start_date_local: startLocal,
        elapsed_time: String(elapsed),
        description,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return reply.code(502).send({ error: 'strava_post_failed', detail: detail.slice(0, 300) });
    }
    const created = (await res.json()) as any;
    return reply.send({ ok: true, strava_activity_id: created.id });
  });
}
