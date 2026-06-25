-- 017_strava_connections.sql
-- Stores each user's Strava OAuth tokens for the two-way pipe:
--   • import: pull completed runs from Strava, mark plan run-days covered
--   • post:   push Arcus Hyrox sessions to the user's Strava feed
--
-- Tokens are written ONLY by the server (service role) during the OAuth
-- callback and on refresh. Access tokens are short-lived (~6h); the server
-- refreshes with the stored refresh_token before any Strava API call.
--
-- One Strava account per user (PK on user_id). Re-connecting upserts.

create table if not exists public.strava_connections (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  strava_athlete_id   bigint not null,
  access_token        text not null,
  refresh_token       text not null,
  expires_at          bigint not null,            -- epoch seconds when access_token expires
  scope               text,                       -- granted scopes, comma-joined
  athlete_firstname   text,
  athlete_lastname    text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_strava_connections_athlete
  on public.strava_connections (strava_athlete_id);

-- RLS: the server (service role) bypasses RLS for all writes. We expose a
-- read-own policy so a future direct supabase-js read of connection status
-- is safe; tokens themselves are never selected client-side (the server
-- returns only a sanitized status).
alter table public.strava_connections enable row level security;

drop policy if exists "strava_read_own" on public.strava_connections;
create policy "strava_read_own" on public.strava_connections
  for select to authenticated using (auth.uid() = user_id);
