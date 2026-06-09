-- 016_trainer_relationships.sql
-- Trainer ↔ client relationships for gym coaches managing Hyrox athletes.
--
-- Two tables:
--   trainer_relationships: active (or revoked) trainer ↔ client edges
--   trainer_invites: pending invitations sent by trainers, accepted by
--                    clients via shareable invite_code
--
-- v1 permissions are simple: trainer gets READ-ONLY access to client's
-- training surface (profile basics, plan progress, PRs, workout logs).
-- No writes from trainer side in v1. Per-permission gating may come in
-- v1.1 via a permissions jsonb column.
--
-- Both tables use partial-unique indexes for the "one active relationship
-- per (trainer, client)" / "one pending invite per (trainer, email)"
-- invariants, since PG doesn't allow UNIQUE constraints with WHERE clauses
-- directly.
--
-- RLS philosophy:
--   trainer_relationships — trainer reads own rows; client reads own rows.
--                            Writes are server-mediated (via accept/revoke
--                            endpoints).
--   trainer_invites — trainer reads own rows. Recipient lookups go through
--                     the server using the invite_code, which is the
--                     unguessable token.

begin;

-- ── trainer_relationships ──────────────────────────────────────────────
create table public.trainer_relationships (
  id           uuid primary key default gen_random_uuid(),
  trainer_id   uuid not null references auth.users(id) on delete cascade,
  client_id    uuid not null references auth.users(id) on delete cascade,
  accepted_at  timestamptz not null default now(),
  revoked_at   timestamptz,
  revoked_by   text check (revoked_by in ('trainer','client') or revoked_by is null),
  created_at   timestamptz not null default now(),

  -- Self-coaching is nonsense.
  check (trainer_id <> client_id)
);

-- One active relationship per (trainer, client) pair. Re-invites after
-- revocation are allowed (create a new row).
create unique index idx_one_active_trainer_client
  on public.trainer_relationships (trainer_id, client_id)
  where revoked_at is null;

create index idx_trainer_rel_trainer on public.trainer_relationships(trainer_id);
create index idx_trainer_rel_client  on public.trainer_relationships(client_id);

alter table public.trainer_relationships enable row level security;

drop policy if exists "trainer_rel_select_trainer" on public.trainer_relationships;
create policy "trainer_rel_select_trainer" on public.trainer_relationships
  for select using (auth.uid() = trainer_id);

drop policy if exists "trainer_rel_select_client" on public.trainer_relationships;
create policy "trainer_rel_select_client" on public.trainer_relationships
  for select using (auth.uid() = client_id);

-- No insert/update/delete policies — all writes go through server with
-- service role, gated by the API permission logic.


-- ── trainer_invites ────────────────────────────────────────────────────
create table public.trainer_invites (
  id            uuid primary key default gen_random_uuid(),
  trainer_id    uuid not null references auth.users(id) on delete cascade,
  email         text not null,
  invite_code   text not null unique,
  status        text not null default 'pending'
                  check (status in ('pending','accepted','declined','expired','revoked')),
  expires_at    timestamptz not null default (now() + interval '14 days'),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);

-- One pending invite per (trainer, email). Re-sending an invite after the
-- prior one expired or was declined is allowed (insert a new row).
create unique index idx_one_pending_invite
  on public.trainer_invites (trainer_id, lower(email))
  where status = 'pending';

create index idx_trainer_invite_trainer on public.trainer_invites(trainer_id);
create index idx_trainer_invite_email   on public.trainer_invites(lower(email));
create index idx_trainer_invite_code    on public.trainer_invites(invite_code);

alter table public.trainer_invites enable row level security;

drop policy if exists "trainer_invite_select_trainer" on public.trainer_invites;
create policy "trainer_invite_select_trainer" on public.trainer_invites
  for select using (auth.uid() = trainer_id);

-- Clients look up invites via API using the code (server-mediated). No
-- client-side RLS read policy on this table — the invite_code is the
-- capability.

commit;
