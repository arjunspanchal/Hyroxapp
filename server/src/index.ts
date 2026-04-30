import Fastify from 'fastify';
import cors from '@fastify/cors';
import 'dotenv/config';
import { healthRoutes } from './routes/health.js';
import { planRoutes } from './routes/plans.js';
import { workoutRoutes } from './routes/workouts.js';
import { raceRoutes } from './routes/races.js';
import { progressRoutes } from './routes/progress.js';
import { exerciseRoutes } from './routes/exercises.js';
import { prRoutes } from './routes/prs.js';

const server = Fastify({ logger: true });

async function start() {
  await server.register(cors, {
    origin: true,
  });

  // Routes
  await server.register(healthRoutes);
  await server.register(planRoutes, { prefix: '/api/plans' });
  await server.register(workoutRoutes, { prefix: '/api/workouts' });
  await server.register(raceRoutes, { prefix: '/api/races' });
  await server.register(progressRoutes, { prefix: '/api/progress' });
  await server.register(exerciseRoutes, { prefix: '/api/exercises' });
  await server.register(prRoutes, { prefix: '/api/prs' });

  const port = parseInt(process.env.PORT || '3000', 10);
  const host = process.env.HOST || '0.0.0.0';

  try {
    await server.listen({ port, host });
    console.log(`Server running on http://${host}:${port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
}

start();
