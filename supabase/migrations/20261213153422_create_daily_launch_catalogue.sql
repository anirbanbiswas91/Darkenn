-- The new catalogue and results exist alongside the previous launch until its reviewed cutover.
create table private.daily_launch_state (
  singleton boolean primary key default true check (singleton),
  cutover_date date not null,
  reset_at timestamptz not null,
  ranked_open boolean not null default false
);

create function private.daily_launch_valid_cells(p_board jsonb, p_size integer)
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select case when jsonb_typeof(p_board) = 'array' then
    jsonb_array_length(p_board) = p_size * p_size
    and not exists (
      select from jsonb_array_elements(p_board) as cells(cell)
      where jsonb_typeof(cell) <> 'number' or cell::text not in ('0', '1')
    )
  else false end
$$;

create function private.daily_launch_commitment(p_board jsonb)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select encode(sha256(convert_to(translate(p_board::text, '[, ]', ''), 'UTF8')), 'hex')
$$;

create table private.daily_launch_puzzles (
  id uuid primary key default gen_random_uuid(),
  puzzle_date date not null,
  ruleset text not null,
  grid_size integer not null,
  generator_version text not null,
  scoring_version text not null,
  policy_version text not null check (length(btrim(policy_version)) between 1 and 80),
  catalogue_version text not null check (length(btrim(catalogue_version)) between 1 and 80),
  par integer not null check (par between 1 and grid_size * grid_size),
  selection_source text not null check (selection_source in ('generated', 'catalogue', 'fallback')),
  metrics jsonb not null default '{}'::jsonb check (jsonb_typeof(metrics) = 'object'),
  board jsonb not null,
  practice_board jsonb not null,
  board_hash text generated always as (private.daily_launch_commitment(board)) stored,
  canonical_key text generated always as (private.daily_ranked_canonical(board, grid_size)) stored,
  practice_key text generated always as (private.daily_ranked_canonical(practice_board, grid_size)) stored,
  unique (puzzle_date, ruleset, grid_size),
  unique (id, puzzle_date, ruleset, grid_size),
  check (
    (ruleset = 'full-light' and grid_size between 4 and 7
      and generator_version = 'daily-v3' and scoring_version = 'daily-score-v3')
    or (ruleset = 'half-light' and grid_size between 4 and 8
      and generator_version = 'half-light-daily-v1' and scoring_version = 'half-light-daily-score-v1')
  ),
  check (private.daily_launch_valid_cells(board, grid_size) and board @> '[1]'::jsonb),
  check (private.daily_launch_valid_cells(practice_board, grid_size) and practice_board @> '[1]'::jsonb),
  check (canonical_key <> practice_key)
);

create table private.daily_launch_board_keys (
  canonical_key text primary key check (canonical_key ~ '^[3-8]:[01]+$'),
  pool text not null check (pool in ('campaign', 'ranked', 'practice')),
  reusable boolean not null default false,
  check (not reusable or (pool = 'ranked' and canonical_key like '4:%'))
);

create function private.daily_launch_schedule_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_rotation boolean;
begin
  if tg_op <> 'INSERT' then
    raise exception 'Published Daily launch puzzles are immutable';
  end if;

  v_rotation := new.ruleset = 'full-light' and new.grid_size = 4;
  insert into private.daily_launch_board_keys (canonical_key, pool, reusable)
    values (new.canonical_key, 'ranked', v_rotation)
    on conflict (canonical_key) do nothing;
  if not found and (not v_rotation or not exists (
    select from private.daily_launch_board_keys
    where canonical_key = new.canonical_key and pool = 'ranked' and reusable
  )) then
    raise unique_violation using message = 'Daily ranked board overlaps a reserved board pattern';
  end if;

  insert into private.daily_launch_board_keys (canonical_key, pool)
    values (new.practice_key, 'practice');
  return new;
end;
$$;

create trigger daily_launch_schedule_guard
after insert or update or delete on private.daily_launch_puzzles
for each row execute function private.daily_launch_schedule_guard();

create table private.daily_launch_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  puzzle_id uuid not null,
  puzzle_date date not null,
  ruleset text not null,
  grid_size integer not null,
  entitlement_grid integer generated always as (case when ruleset = 'half-light' then 0 else grid_size end) stored,
  nickname text not null check (nickname ~ '^[A-Za-z0-9]{4,15}$'),
  board jsonb not null check (private.daily_launch_valid_cells(board, grid_size)),
  fold_axes smallint not null default 0 check (fold_axes between 0 and 3 and (ruleset = 'half-light' or fold_axes = 0)),
  moves integer not null default 0 check (moves between 0 and 4096),
  actions jsonb not null default '[]'::jsonb check (jsonb_typeof(actions) = 'array' and jsonb_array_length(actions) <= 4096),
  status text not null default 'running' check (status in ('running', 'forfeited', 'solved')),
  started_at timestamptz not null check ((started_at at time zone 'UTC')::date = puzzle_date),
  ended_at timestamptz check (ended_at >= started_at and (ended_at at time zone 'UTC')::date = puzzle_date),
  check ((status = 'running') = (ended_at is null)),
  check (status <> 'solved' or (fold_axes = 0 and not board @> '[1]'::jsonb)),
  unique (user_id, puzzle_date, ruleset, entitlement_grid),
  foreign key (puzzle_id, puzzle_date, ruleset, grid_size)
    references private.daily_launch_puzzles (id, puzzle_date, ruleset, grid_size)
);

create table private.daily_launch_scores (
  attempt_id uuid primary key references private.daily_launch_attempts (id) on delete cascade,
  par integer not null check (par > 0),
  moves integer not null check (moves between par and 4096),
  elapsed_ms integer not null check (elapsed_ms between 1 and 86399999),
  score integer not null check (score >= 0),
  completed_at timestamptz not null
);

create index daily_launch_attempts_puzzle_idx on private.daily_launch_attempts (puzzle_id) where status = 'solved';

alter table private.daily_launch_state enable row level security;
alter table private.daily_launch_puzzles enable row level security;
alter table private.daily_launch_board_keys enable row level security;
alter table private.daily_launch_attempts enable row level security;
alter table private.daily_launch_scores enable row level security;
revoke all on table private.daily_launch_state, private.daily_launch_puzzles, private.daily_launch_board_keys,
  private.daily_launch_attempts, private.daily_launch_scores from public, anon, authenticated, service_role;
revoke all on function private.daily_launch_valid_cells(jsonb, integer), private.daily_launch_commitment(jsonb),
  private.daily_launch_schedule_guard() from public, anon, authenticated, service_role;

create view public.daily_launch_leaderboard
with (security_barrier = true) as
select puzzle.ruleset, puzzle.puzzle_date, puzzle.grid_size, attempt.nickname, result.moves, result.par,
  result.elapsed_ms, result.score,
  row_number() over (
    partition by puzzle.id order by result.moves, result.elapsed_ms, result.completed_at, attempt.id
  ) as rank_position,
  puzzle.generator_version, puzzle.scoring_version
from private.daily_launch_scores as result
join private.daily_launch_attempts as attempt on attempt.id = result.attempt_id and attempt.status = 'solved'
join private.daily_launch_puzzles as puzzle on puzzle.id = attempt.puzzle_id;

revoke all on table public.daily_launch_leaderboard from public, anon, authenticated, service_role;
grant select on table public.daily_launch_leaderboard to anon, authenticated, service_role;
