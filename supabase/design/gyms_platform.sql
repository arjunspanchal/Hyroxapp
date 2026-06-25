-- ─────────────────────────────────────────────────────────────────────────
-- DESIGN DRAFT — Gyms platform (v2). NOT APPLIED. NOT in the numbered
-- migration sequence. This file is a reviewable schema proposal kept under
-- supabase/design/ so it can never be auto-run. Build after the July beta.
--
-- Goal: make a gym a first-class entity so we can support
--   • Google-located gyms (Places ID + lat/lng)
--   • per-gym equipment (drives "which gym am I at today?" → load its kit)
--   • a brand/join code so an athlete onboards straight into a gym
--   • trainers ↔ gyms ↔ athletes (extends the existing trainer_relationships)
--
-- Ties into:
--   • src/lib/constants.ts EquipmentList — gym_equipment.equipment uses the
--     same vocabulary (normalize casing first; see task #40).
--   • profiles.available_equipment — seeded from a gym's equipment on join.
--   • 016_trainer_relationships.sql — a gym's trainers see its athletes.
-- ─────────────────────────────────────────────────────────────────────────

-- A physical gym / box. google_place_id is nullable until linked from the
-- Places picker; brand_code is the short human code athletes type to join.
create table public.gyms (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  google_place_id   text unique,                 -- Google Places ID, once linked
  formatted_address text,
  lat               double precision,
  lng               double precision,
  brand_code        text unique,                 -- e.g. "PIRAMAL01" — case-insensitive on lookup
  logo_url          text,
  owner_user_id     uuid references auth.users(id) on delete set null,
  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);
create index idx_gyms_brand_code on public.gyms (lower(brand_code));

-- Which Hyrox-relevant equipment a gym has. present=false lets a gym
-- explicitly mark "we don't have a ski erg" so athletes inherit a correct
-- available_equipment and the plan auto-substitutes that station.
create table public.gym_equipment (
  gym_id     uuid not null references public.gyms(id) on delete cascade,
  equipment  text not null,                       -- matches EquipmentList vocabulary
  present    boolean not null default true,
  primary key (gym_id, equipment)
);

-- Links athletes AND trainers to a gym, with a role. One user can belong to
-- multiple gyms (home gym + a travel gym).
create table public.gym_members (
  gym_id    uuid not null references public.gyms(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null check (role in ('owner','trainer','athlete')),
  joined_at timestamptz default now(),
  primary key (gym_id, user_id)
);
create index idx_gym_members_user on public.gym_members (user_id);

-- profiles gains a home gym and (optionally) the gym being trained at today.
-- "today's gym" drives equipment resolution for the current session without
-- mutating available_equipment.
-- alter table public.profiles
--   add column home_gym_id    uuid references public.gyms(id) on delete set null,
--   add column current_gym_id uuid references public.gyms(id) on delete set null;

-- ── Brand-code onboarding flow ────────────────────────────────────────────
--   1. Athlete enters brand_code at onboarding (case-insensitive lookup).
--   2. Resolve the gym → insert gym_members(role='athlete') + set home_gym_id.
--   3. Seed profiles.available_equipment from gym_equipment where present=true.
--   4. The gym's trainers see the athlete via gym_members; a trainer_invite is
--      auto-satisfied so the existing trainer dashboard lights up.
--
-- ── "Different gym today" flow (no full platform needed for the beta) ──────
--   The per-session equipment override already shipped (skip / substitute).
--   Once gyms exist, the session can additionally offer "Training at <gym>?"
--   to load that gym's equipment for the day via current_gym_id.

-- ── RLS sketch ────────────────────────────────────────────────────────────
--   gyms            : SELECT for members; INSERT/UPDATE by owner; trainers update equipment.
--   gym_equipment   : SELECT for members; write by owner/trainer of that gym.
--   gym_members     : a user SELECTs rows for gyms they belong to; owner/trainer manage rows.
--   All policies gate on a helper: is_member_of(gym_id, auth.uid()).
