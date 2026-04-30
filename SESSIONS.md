# Hyrox v1 audit migration — sessions log

This doc tracks the multi-PR audit and migration off the algorithmic synthesis stack toward founder-authored published plans. Updated per PR. See `memory/MEMORY.md` for cross-session reference notes.

## 1. Closed audit findings

- **Finding 1 (PR 4):** Plans were algorithmically generated from `templates.ts + weakness-engine.ts + personalization.ts`. Dead. The `/api/plans/generate` route, `plan-generator.ts`, and `personalization.ts` all deleted in PR 4. Plans now load from `published_plans` table (founder-authored content).
- **Finding 4 (PR 4):** Broken `.eq('id', userId)` query at the old `server/src/routes/plans.ts:23` (used `profiles.id` after migration 004 changed PK to `user_id`). Died with the `/generate` route handler in PR 4.

## 2. Deferred items

- **plan.tsx annotations** — gated on extending `GET /api/plans` payload with per-workout `stations: string[]`. ~15 LOC server change. Revisit when published-plan library grows beyond one plan. Trigger: library size, not time.
- **templates.ts deletion** — bundled into PR 8 (AddWorkoutModal removal). The file currently has a `TODO(PR 8)` comment at the top. Last consumers are `getAllTemplateEntries` and `getTemplateByKey` helpers in `server/src/routes/workouts.ts:14, 28`.
- **package.json dependency audit** — after PR 6 deletes the live-mode prototype, some deps (gesture-handler, reanimated) may become unused. Flag for review after PR 6 lands; don't auto-remove since PR 8's plan UI work may still need them.
- **plan.tsx "Regenerate plan" button (line 200)** — currently a benign idempotent no-op after PR 3 cutover. Strip in PR 8 with the rest of the read-only-plan edit affordances. If PR 8 slips by more than 1-2 sessions, replace with a 5-line disabled state ("Plan locked").
- **workouts.ts:280 "no plan" string** — already updated once in PR 5 ("Set up a plan from the Today tab"). May want a second pass in PR 9's UI copy sweep.
- **weakness-engine.ts** — kept in PR 4 (it powers race-analysis bucket display). Watch for it sneaking back into plan generation; its v1 role is post-race analysis only.

## 3. PR log

- **PR 1** (007 migration) — `published_plans` table + Intermediate v1 seed (12 weeks, 48 workouts, 137 exercises). DB-only, zero runtime risk. Content flagged pre-trainer-review in `internal_notes`.
- **PR 2** (008 migration) — `POST /api/plans/assign` endpoint backed by `SECURITY DEFINER` Postgres function. Idempotency on `(user_id, published_plan_id) WHERE status='active'`. Conflict guard returns existing IDs in payload. 27/27 smoke tests post-mid-plan-bug fix.
- **PR 3** (009 migration) — Client cutover: onboarding/useWorkout/race-analysis switched from `/generate` to `/assign`. `PATCH /api/plans/active { race_date }` rebase endpoint added (called by PR 12). Dev DB wipe SQL at `supabase/dev-db-wipe.sql`. Race-analysis screen made read-only (option b).
- **PR 4** (010 migration) — Synthesis stack delete: `plan-generator.ts`, `personalization.ts`, the `/generate` route. `is_active` column dropped from `training_plans`. Four `.eq('is_active', true)` sites switched to `.eq('status', 'active')`. Two audit blind spots caught by grep-before-delete: `weakness-engine.ts` kept (races.ts dep), `templates.ts` kept (workouts.ts dep, dies in PR 8). Prod legacy archival SQL at `supabase/prod-legacy-archive.sql`.
- **PR 5** — Render-layer annotations moved to client: `src/lib/annotations/{equipmentSwap, paceFromRaceTime, annotateWorkout}.ts`. Wired into ExerciseCard, today.tsx, workout-session.tsx. Server `equipment-swap.ts` and `pace-calculator.ts` deleted. Workouts.ts:280 string fix bundled. Net −90 LOC.

## 4. Locked conventions (refer back when adding new annotations or tests)

- **Swap pill format:** `Swap: <Original Station> → <Alt Name>` (e.g., `Swap: Rowing → Air Bike Sprint`)
- **Pace inline format:** `<sets> sets · <distance> · <range> /km`
- **Pace zone format:** `<min>:<sec>–<min>:<sec> /km` (e.g., `5:05–5:25 /km`)
- **Pattern: regression test before implementation.** For risky changes, write the failing test first. PR 2's mid-plan test, PR 4's `010 doesn't exist yet` guard, PR 5's `modules don't exist yet` guard all caught real issues at the migration boundary. Three PRs in a row, earned its keep.
- **Pattern: grep before delete.** PR 4 found two audit blind spots (`weakness-engine.ts` used by races.ts, `templates.ts` used by workouts.ts) that would have been runtime breakages. Always grep all code paths before deleting a file.
- **Pattern: dev/prod archival as separate one-shot SQL files.** Migrations auto-run; archival is intentional. Keep them in `supabase/dev-db-wipe.sql` and `supabase/prod-legacy-archive.sql`, quote in PR descriptions.
