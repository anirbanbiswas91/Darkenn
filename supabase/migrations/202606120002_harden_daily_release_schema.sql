-- Sprint 11 production hardening.
-- This migration addresses Supabase advisor findings without changing gameplay semantics.

-- The public leaderboard view should evaluate permissions as the caller instead of the view owner.
-- To keep the read surface safe, browser roles receive column-level SELECT only for leaderboard-safe
-- daily_scores fields. Private identity, attempt, validation, signature, and hash columns stay hidden.
alter view public.daily_leaderboard
  set (security_invoker = true, security_barrier = true);

grant select (
  id,
  mode,
  puzzle_key,
  grid_size,
  difficulty,
  generator_version,
  nickname,
  moves,
  time_ms,
  score,
  created_at
) on table public.daily_scores to anon;

grant select (
  id,
  mode,
  puzzle_key,
  grid_size,
  difficulty,
  generator_version,
  nickname,
  moves,
  time_ms,
  score,
  created_at
) on table public.daily_scores to authenticated;

drop policy if exists "Public can read leaderboard-safe Daily score rows" on public.daily_scores;
create policy "Public can read leaderboard-safe Daily score rows"
  on public.daily_scores
  for select
  to anon, authenticated
  using (true);

-- Make auth.uid() an initPlan in player RLS policies so it is not re-evaluated per row.
drop policy if exists "Players can read their own profile" on public.players;
create policy "Players can read their own profile"
  on public.players
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Players can create their own profile" on public.players;
create policy "Players can create their own profile"
  on public.players
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- Cover the composite foreign key from daily_scores to daily_attempts for delete/update planning.
create index if not exists daily_scores_attempt_identity_fk_idx
  on public.daily_scores (
    attempt_id,
    user_id,
    mode,
    puzzle_key,
    grid_size,
    difficulty,
    generator_version
  );
