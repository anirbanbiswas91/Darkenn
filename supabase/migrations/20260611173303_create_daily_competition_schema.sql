create extension if not exists pgcrypto with schema extensions;

create table if not exists public.daily_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null default 'daily',
  puzzle_key date not null,
  grid_size integer not null,
  difficulty text not null,
  generator_version text not null default 'daily-v1',
  status text not null default 'revealed',
  revealed_at timestamptz not null default now(),
  completed_at timestamptz,
  forfeited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_attempts_mode_check
    check (mode = 'daily'),
  constraint daily_attempts_grid_size_check
    check (grid_size between 4 and 7),
  constraint daily_attempts_difficulty_check
    check (difficulty in ('easy', 'medium', 'hard', 'expert')),
  constraint daily_attempts_minimum_bracket_check
    check (not (grid_size = 4 and difficulty = 'easy')),
  constraint daily_attempts_generator_version_check
    check (generator_version = 'daily-v1'),
  constraint daily_attempts_status_check
    check (status in ('revealed', 'completed', 'forfeited', 'invalid')),
  constraint daily_attempts_terminal_timestamp_check
    check (
      (
        status = 'completed'
        and completed_at is not null
        and forfeited_at is null
      )
      or (
        status = 'forfeited'
        and forfeited_at is not null
        and completed_at is null
      )
      or (
        status in ('revealed', 'invalid')
        and completed_at is null
        and forfeited_at is null
      )
    ),
  constraint daily_attempts_user_bracket_unique
    unique (user_id, mode, puzzle_key, grid_size, difficulty, generator_version),
  constraint daily_attempts_identity_unique
    unique (id, user_id, mode, puzzle_key, grid_size, difficulty, generator_version)
);

comment on table public.daily_attempts is
  'Server-owned Daily first reveal records. One row per auth user and Daily bracket; browser clients may not write directly.';

comment on constraint daily_attempts_user_bracket_unique on public.daily_attempts is
  'Fairness boundary: one official Daily attempt per auth user, puzzle date, grid size, difficulty, and generator version.';

create index if not exists daily_attempts_bracket_status_idx
  on public.daily_attempts (mode, puzzle_key, grid_size, difficulty, generator_version, status);

create table if not exists public.daily_scores (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null,
  mode text not null default 'daily',
  puzzle_key date not null,
  grid_size integer not null,
  difficulty text not null,
  generator_version text not null default 'daily-v1',
  moves integer not null,
  min_moves integer not null,
  time_ms integer not null,
  score integer not null,
  puzzle_hash text not null,
  validation_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_scores_attempt_identity_fk
    foreign key (
      attempt_id,
      user_id,
      mode,
      puzzle_key,
      grid_size,
      difficulty,
      generator_version
    )
    references public.daily_attempts (
      id,
      user_id,
      mode,
      puzzle_key,
      grid_size,
      difficulty,
      generator_version
    )
    on delete cascade,
  constraint daily_scores_mode_check
    check (mode = 'daily'),
  constraint daily_scores_grid_size_check
    check (grid_size between 4 and 7),
  constraint daily_scores_difficulty_check
    check (difficulty in ('easy', 'medium', 'hard', 'expert')),
  constraint daily_scores_minimum_bracket_check
    check (not (grid_size = 4 and difficulty = 'easy')),
  constraint daily_scores_generator_version_check
    check (generator_version = 'daily-v1'),
  constraint daily_scores_moves_check
    check (moves > 0),
  constraint daily_scores_min_moves_check
    check (min_moves > 0 and min_moves <= moves),
  constraint daily_scores_time_ms_check
    check (time_ms > 0),
  constraint daily_scores_score_check
    check (score >= 0),
  constraint daily_scores_nickname_format
    check (nickname ~ '^[A-Za-z0-9]{4,15}$'),
  constraint daily_scores_validation_version_check
    check (length(validation_version) > 0),
  constraint daily_scores_puzzle_hash_check
    check (length(puzzle_hash) > 0),
  constraint daily_scores_attempt_unique
    unique (attempt_id),
  constraint daily_scores_user_bracket_unique
    unique (user_id, mode, puzzle_key, grid_size, difficulty, generator_version)
);

comment on table public.daily_scores is
  'Server-validated Daily leaderboard rows. Practice replays and direct browser writes are not allowed.';

comment on constraint daily_scores_user_bracket_unique on public.daily_scores is
  'Global leaderboard fairness boundary: only one accepted official score per auth user and Daily bracket.';

create index if not exists daily_scores_rank_idx
  on public.daily_scores (
    mode,
    puzzle_key,
    grid_size,
    difficulty,
    generator_version,
    moves asc,
    time_ms asc,
    created_at asc
  );

create index if not exists daily_scores_user_idx
  on public.daily_scores (user_id, created_at desc);

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

create table if not exists private.daily_score_audit (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid,
  user_id uuid,
  mode text,
  puzzle_key date,
  grid_size integer,
  difficulty text,
  generator_version text,
  accepted boolean not null default false,
  rejection_code text,
  rejection_details jsonb not null default '{}'::jsonb,
  validation_version text,
  created_at timestamptz not null default now()
);

comment on table private.daily_score_audit is
  'Private score validation diagnostics. Do not expose through the browser Data API.';

alter table public.daily_attempts enable row level security;
alter table public.daily_scores enable row level security;
alter table private.daily_score_audit enable row level security;

revoke all on table public.daily_attempts from anon;
revoke all on table public.daily_attempts from authenticated;
revoke all on table public.daily_scores from anon;
revoke all on table public.daily_scores from authenticated;
revoke all on table private.daily_score_audit from anon;
revoke all on table private.daily_score_audit from authenticated;

grant select, insert, update on table public.daily_attempts to service_role;
grant select, insert, update on table public.daily_scores to service_role;
grant usage on schema private to service_role;
grant select, insert on table private.daily_score_audit to service_role;

drop policy if exists "Service role manages Daily attempts" on public.daily_attempts;
create policy "Service role manages Daily attempts"
  on public.daily_attempts
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Service role manages Daily scores" on public.daily_scores;
create policy "Service role manages Daily scores"
  on public.daily_scores
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Service role writes Daily score audit" on private.daily_score_audit;
create policy "Service role writes Daily score audit"
  on private.daily_score_audit
  for all
  to service_role
  using (true)
  with check (true);

drop view if exists public.daily_leaderboard;
create view public.daily_leaderboard
with (security_barrier = true) as
select
  mode,
  puzzle_key,
  grid_size,
  difficulty,
  generator_version,
  nickname,
  moves,
  time_ms,
  score,
  created_at,
  rank() over (
    partition by mode, puzzle_key, grid_size, difficulty, generator_version
    order by moves asc, time_ms asc, created_at asc, id asc
  ) as rank_position
from public.daily_scores;

comment on view public.daily_leaderboard is
  'Safe public read surface for Daily rankings. It intentionally exposes no user_id, attempt_id, provider, email, move sequence, or audit data.';

revoke all on table public.daily_leaderboard from anon;
revoke all on table public.daily_leaderboard from authenticated;
grant select on table public.daily_leaderboard to anon;
grant select on table public.daily_leaderboard to authenticated;

-- Rollback notes:
-- 1. Drop public.daily_leaderboard before dropping public.daily_scores.
-- 2. Drop private.daily_score_audit before dropping the private schema.
-- 3. Do not drop production tables with live scores without a verified backup.
