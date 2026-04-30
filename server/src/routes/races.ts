import { FastifyInstance } from 'fastify';
import { authenticate, getUserId } from '../lib/auth.js';
import { supabase } from '../lib/supabase.js';
import { analyzeWeaknesses } from '../lib/weakness-engine.js';

type Bucket = 'critical' | 'needs_work' | 'strong';

interface StationTimeInput {
  station: string;
  time_seconds: number;
}

/**
 * Classify a station's severity score into a UI bucket.
 * severity = ratio over benchmark (e.g. 0.5 = 50% over target time).
 */
function computeBucket(severity: number): Bucket {
  if (severity > 0.3) return 'critical';
  if (severity > 0.05) return 'needs_work';
  return 'strong';
}

function buildAnalysis(stationTimes: StationTimeInput[]) {
  return analyzeWeaknesses(stationTimes).map((a) => ({
    ...a,
    bucket: computeBucket(a.severity),
  }));
}

export async function raceRoutes(server: FastifyInstance) {
  server.addHook('onRequest', authenticate);

  // POST /api/races — create a race result + return analysis
  server.post('/', async (request, reply) => {
    const userId = getUserId(request);
    const body = request.body as {
      race_name: string;
      race_date: string;
      total_time?: number;
      station_times: StationTimeInput[];
    };

    if (!body.race_name || !body.race_date || !Array.isArray(body.station_times)) {
      reply.code(400).send({ error: 'Missing required fields' });
      return;
    }

    const { data: race, error } = await supabase
      .from('race_results')
      .insert({
        user_id: userId,
        race_name: body.race_name,
        race_date: body.race_date,
        total_time: body.total_time || 0,
        station_times: body.station_times,
      })
      .select('*')
      .single();

    if (error || !race) {
      reply.code(500).send({ error: error?.message || 'Failed to create race' });
      return;
    }

    const analysis = buildAnalysis(body.station_times);

    return { race, analysis };
  });

  // GET /api/races — list user's races, most recent first
  server.get('/', async (request) => {
    const userId = getUserId(request);

    const { data: races } = await supabase
      .from('race_results')
      .select('*')
      .eq('user_id', userId)
      .order('race_date', { ascending: false });

    return { races: races || [] };
  });

  // GET /api/races/latest — return most recent race with computed analysis
  server.get('/latest', async (request) => {
    const userId = getUserId(request);

    const { data: race } = await supabase
      .from('race_results')
      .select('*')
      .eq('user_id', userId)
      .order('race_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!race) {
      return { race: null, analysis: [] };
    }

    const stationTimes = (race.station_times as StationTimeInput[]) || [];
    const analysis = buildAnalysis(stationTimes);

    return { race, analysis };
  });
}
