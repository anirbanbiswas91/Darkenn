alter table public.daily_attempts
  drop constraint if exists daily_attempts_generator_version_check;

alter table public.daily_attempts
  add constraint daily_attempts_generator_version_check
    check (generator_version in ('daily-v1', 'daily-v2'));

alter table public.daily_scores
  drop constraint if exists daily_scores_generator_version_check;

alter table public.daily_scores
  add constraint daily_scores_generator_version_check
    check (generator_version in ('daily-v1', 'daily-v2'));

create index if not exists daily_scores_score_rank_idx
  on public.daily_scores (
    mode,
    puzzle_key,
    grid_size,
    difficulty,
    generator_version,
    score desc,
    moves asc,
    time_ms asc,
    created_at asc,
    id asc
  );

create or replace view public.daily_leaderboard
with (security_invoker = true, security_barrier = true) as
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
    order by score desc, moves asc, time_ms asc, created_at asc, id asc
  ) as rank_position
from public.daily_scores;

comment on view public.daily_leaderboard is
  'Safe public read surface for Daily rankings. It intentionally exposes no user_id, attempt_id, provider, email, move sequence, or audit data.';

revoke all on table public.daily_leaderboard from anon;
revoke all on table public.daily_leaderboard from authenticated;
grant select on table public.daily_leaderboard to anon;
grant select on table public.daily_leaderboard to authenticated;
