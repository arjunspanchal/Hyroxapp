import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from '../lib/api';

// ── Domain shapes ─────────────────────────────────────────────────────

export interface TrainerClient {
  client_id: string;
  relationship_id: string;
  accepted_at: string;
  profile?: {
    user_id: string;
    full_name: string | null;
    avatar_url: string | null;
    race_name: string | null;
    race_date: string | null;
    experience_level: string | null;
    division: string | null;
  } | null;
  plan?: {
    user_id: string;
    current_week: number;
    total_weeks: number;
    current_phase: string;
    start_date: string;
    race_date: string | null;
  } | null;
}

export interface TrainerInvite {
  id: string;
  trainer_id: string;
  email: string;
  invite_code: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked';
  expires_at: string;
  created_at: string;
  responded_at: string | null;
  trainer_name?: string | null;
}

export interface MyTrainer {
  relationship_id: string;
  trainer_id: string;
  full_name: string | null;
  avatar_url: string | null;
  accepted_at: string;
}

export interface ClientDetail {
  client_id: string;
  profile: any;
  plan: any;
  recent_logs: any[];
  pr_total: number;
}

// ── Hooks ─────────────────────────────────────────────────────────────

/**
 * GET /api/trainer/clients — for a user acting as a trainer.
 */
export function useTrainerClients() {
  const [clients, setClients] = useState<TrainerClient[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await api.get<{ clients: TrainerClient[] }>('/api/trainer/clients');
      setClients(r.clients);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load clients');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return { clients, loading, error, refresh: load };
}

/**
 * GET /api/trainer/invitations-received — pending invites for the user.
 */
export function useReceivedInvitations() {
  const [invites, setInvites] = useState<TrainerInvite[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get<{ invites: TrainerInvite[] }>('/api/trainer/invitations-received');
      setInvites(r.invites);
    } catch {
      setInvites([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const accept = useCallback(async (code: string) => {
    const r = await api.post<{ kind: string; trainer_id?: string }>(
      `/api/trainer/invitations/${code}/accept`,
      {}
    );
    await load();
    return r;
  }, [load]);

  const decline = useCallback(async (code: string) => {
    const r = await api.post<{ kind: string }>(`/api/trainer/invitations/${code}/decline`, {});
    await load();
    return r;
  }, [load]);

  return { invites, loading, refresh: load, accept, decline };
}

/**
 * GET /api/trainer/invitations-sent — trainer's outbound invites.
 */
export function useSentInvitations() {
  const [invites, setInvites] = useState<TrainerInvite[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get<{ invites: TrainerInvite[] }>('/api/trainer/invitations-sent');
      setInvites(r.invites);
    } catch {
      setInvites([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const create = useCallback(async (email: string) => {
    const r = await api.post<{ invite: TrainerInvite; share_text: string }>(
      '/api/trainer/invite',
      { email }
    );
    await load();
    return r;
  }, [load]);

  const revoke = useCallback(async (id: string) => {
    await api.delete(`/api/trainer/invitations/${id}`);
    await load();
  }, [load]);

  return { invites, loading, refresh: load, create, revoke };
}

/**
 * GET /api/trainer/my-trainers — for client to see who has access.
 */
export function useMyTrainers() {
  const [trainers, setTrainers] = useState<MyTrainer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get<{ trainers: MyTrainer[] }>('/api/trainer/my-trainers');
      setTrainers(r.trainers);
    } catch {
      setTrainers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const revoke = useCallback(async (relationshipId: string) => {
    await api.delete(`/api/trainer/relationships/${relationshipId}`);
    await load();
  }, [load]);

  return { trainers, loading, refresh: load, revoke };
}

/**
 * GET /api/trainer/clients/:id — one client snapshot.
 */
export function useClientDetail(clientId: string | null | undefined) {
  const [detail, setDetail] = useState<ClientDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!clientId) { setDetail(null); setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const r = await api.get<ClientDetail>(`/api/trainer/clients/${clientId}`);
      setDetail(r);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load client');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return { detail, loading, error, refresh: load };
}
