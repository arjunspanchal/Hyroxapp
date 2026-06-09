import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export interface Profile {
  user_id: string;
  full_name: string | null;
  date_of_birth: string | null;   // ISO YYYY-MM-DD
  gender: string | null;
  avatar_url: string | null;

  experience_level: 'beginner' | 'intermediate' | 'competitive' | null;
  days_per_week: number | null;
  training_day_indices: number[] | null;
  session_duration_min: number | null;

  // Fitness baseline (collected during onboarding step 9)
  row_500m_seconds: number | null;
  wall_ball_unbroken: number | null;
  plank_hold_seconds: number | null;
  body_weight_kg: number | null;
  deadlift_ratio: number | null;

  // Most recent 5km_run PR (by achieved_on desc). NOT a profile column —
  // derived in useProfile from pr_records. Pace annotation reads this
  // instead of the dropped profiles.five_k_seconds column. null when
  // the user has no 5km PR.
  most_recent_5km_pr_seconds: number | null;

  race_name: string | null;
  race_date: string | null;        // ISO YYYY-MM-DD

  gym_name: string | null;
  gym_location: string | null;
  available_equipment: string[];

  has_done_hyrox: boolean;
  race_count: number;
  best_time_seconds: number | null;

  onboarded: boolean;

  created_at: string;
  updated_at: string;
}

// Partial type for updates — every field optional, user_id inferred from session
export type ProfileUpdate = Partial<Omit<Profile, 'user_id' | 'created_at' | 'updated_at'>>;

/**
 * Single source of truth for the current user's profile row.
 * Reads from public.profiles, not auth.user_metadata.
 * A DB trigger ensures the row exists the moment the auth user is created,
 * but we also gracefully self-heal by inserting on first read if missing.
 */
export function useProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;

      let row: Profile | null = null;
      if (data) {
        row = data as Profile;
      } else {
        // Self-heal: trigger should have inserted this but don't crash if not
        const { data: created, error: insertErr } = await supabase
          .from('profiles')
          .insert({ user_id: user.id })
          .select('*')
          .single();
        if (insertErr) throw insertErr;
        row = created as Profile;
      }

      // Fetch the user's most recent 5km_run PR. Joining via two queries
      // keeps the supabase-js call simple — pr_definitions slug lookup,
      // then pr_records by definition. A missing PR is fine; field stays null.
      const { data: def } = await supabase
        .from('pr_definitions')
        .select('id')
        .eq('slug', '5km_run')
        .single();
      if (def) {
        const { data: pr } = await supabase
          .from('pr_records')
          .select('value_seconds')
          .eq('user_id', user.id)
          .eq('pr_definition_id', def.id)
          .order('achieved_on', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        row.most_recent_5km_pr_seconds = pr?.value_seconds ?? null;
      } else {
        row.most_recent_5km_pr_seconds = null;
      }

      setProfile(row);
    } catch (e: any) {
      setError(e.message || 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const update = useCallback(
    async (patch: ProfileUpdate): Promise<Profile> => {
      if (!user) throw new Error('Not signed in');
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('user_id', user.id)
        .select('*')
        .single();
      if (error) throw error;
      setProfile(data as Profile);
      return data as Profile;
    },
    [user]
  );

  return { profile, loading, error, refresh: load, update };
}
