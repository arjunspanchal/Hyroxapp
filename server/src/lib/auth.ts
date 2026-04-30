import { FastifyRequest, FastifyReply } from 'fastify';
import { supabase } from './supabase.js';

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    reply.code(401).send({ error: 'Missing authorization token' });
    return;
  }

  const token = authHeader.substring(7);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);

  if (error || !user) {
    reply.code(401).send({ error: 'Invalid or expired token' });
    return;
  }

  // Attach user to request for downstream use
  (request as any).userId = user.id;
  (request as any).userEmail = user.email;
}

export function getUserId(request: FastifyRequest): string {
  return (request as any).userId;
}
