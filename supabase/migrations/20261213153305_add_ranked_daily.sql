-- New ranked results are kept apart from legacy scores and their public-seed puzzles.
create schema if not exists private;

create function private.daily_ranked_valid_board(p_board jsonb, p_size integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_board) = 'array' then
    jsonb_array_length(p_board) = p_size * p_size
    and p_board @> '[1]'::jsonb
    and not exists (
      select from jsonb_array_elements(p_board) as cells(cell)
      where cell not in ('0'::jsonb, '1'::jsonb)
    )
  else false end
$$;

create function private.daily_ranked_canonical(p_board jsonb, p_size integer)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_board text[] := array(select jsonb_array_elements_text(p_board));
  v_reflected text[];
  v_rotated text[];
  v_best text := array_to_string(v_board, '');
  v_row integer;
  v_col integer;
begin
  for v_turn in 1..4 loop
    v_reflected := array_fill('0'::text, array[p_size * p_size]);
    v_rotated := v_reflected;
    for v_index in 0..(p_size * p_size - 1) loop
      v_row := v_index / p_size;
      v_col := v_index % p_size;
      v_reflected[v_row * p_size + p_size - v_col] := v_board[v_index + 1];
      v_rotated[v_col * p_size + p_size - v_row] := v_board[v_index + 1];
    end loop;
    v_best := least(v_best, array_to_string(v_reflected, ''), array_to_string(v_rotated, ''));
    v_board := v_rotated;
  end loop;
  return p_size::text || ':' || v_best;
end;
$$;

create table private.daily_ranked_challenges (
  puzzle_date date not null,
  ruleset text not null check (ruleset in ('full-light', 'half-light')),
  grid_size integer not null check (grid_size between 4 and 7),
  difficulty text not null check (difficulty in ('medium', 'hard')),
  par integer not null check (par between 1 and grid_size * grid_size),
  board jsonb not null,
  canonical_key text not null,
  practice_board jsonb not null,
  practice_key text generated always as (private.daily_ranked_canonical(practice_board, grid_size)) stored,
  primary key (puzzle_date, ruleset),
  unique (canonical_key),
  check (ruleset = 'full-light' or (grid_size = 4 and par between 3 and 5)),
  check (private.daily_ranked_valid_board(board, grid_size)),
  check (private.daily_ranked_valid_board(practice_board, grid_size)),
  check (canonical_key = private.daily_ranked_canonical(board, grid_size)),
  check (canonical_key <> practice_key)
);

create table private.daily_ranked_puzzle_keys (
  canonical_key text primary key
);

create function private.guard_ranked_daily_schedule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'Published Daily schedule rows are immutable';
  end if;

  -- Reserve both shapes in one index so concurrent imports cannot overlap pools.
  insert into private.daily_ranked_puzzle_keys (canonical_key)
    values (new.canonical_key), (new.practice_key);
  return new;
end;
$$;

create trigger guard_ranked_daily_schedule
after insert or update or delete on private.daily_ranked_challenges
for each row execute function private.guard_ranked_daily_schedule();

create table private.daily_ranked_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  puzzle_date date not null,
  ruleset text not null,
  nickname text not null,
  board jsonb not null,
  fold_axes smallint not null default 0 check (fold_axes between 0 and 3),
  moves integer not null default 0 check (moves >= 0),
  actions jsonb not null default '[]'::jsonb check (jsonb_array_length(actions) <= 4096),
  status text not null default 'running' check (status in ('running', 'solved', 'forfeited')),
  started_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  elapsed_seconds integer check (elapsed_seconds >= 0),
  points integer check (points between 1 and 100),
  unique (user_id, puzzle_date, ruleset),
  foreign key (puzzle_date, ruleset) references private.daily_ranked_challenges (puzzle_date, ruleset),
  check ((status = 'running') = (ended_at is null)),
  check ((status = 'solved') = (points is not null and elapsed_seconds is not null)),
  check (status <> 'solved' or (fold_axes = 0 and not board @> '[1]'::jsonb))
);

create index daily_ranked_attempts_result_idx
  on private.daily_ranked_attempts (ruleset, puzzle_date, moves, elapsed_seconds)
  where status = 'solved';

create index daily_ranked_attempts_challenge_idx on private.daily_ranked_attempts (puzzle_date, ruleset);

alter table private.daily_ranked_challenges enable row level security;
alter table private.daily_ranked_attempts enable row level security;
alter table private.daily_ranked_puzzle_keys enable row level security;
revoke all on table private.daily_ranked_challenges, private.daily_ranked_attempts, private.daily_ranked_puzzle_keys
  from public, anon, authenticated, service_role;

-- Map each physical cell to its visible stack before applying the ordinary cross.
-- This mirrors getLayout and toggleStack without trusting client-computed boards.
create function private.daily_ranked_tap(p_board integer[], p_size integer, p_axes integer, p_index integer)
returns integer[]
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_board integer[] := p_board;
  v_fold_col boolean := (p_axes & 1) <> 0;
  v_fold_row boolean := (p_axes & 2) <> 0;
  v_columns integer := case when v_fold_col then (p_size + 1) / 2 else p_size end;
  v_row integer;
  v_col integer;
begin
  for v_index in 0..(p_size * p_size - 1) loop
    v_row := v_index / p_size;
    v_col := v_index % p_size;
    if v_fold_row then v_row := greatest(v_row, p_size - 1 - v_row) - p_size / 2; end if;
    if v_fold_col then v_col := greatest(v_col, p_size - 1 - v_col) - p_size / 2; end if;
    if abs(v_row - p_index / v_columns) + abs(v_col - p_index % v_columns) <= 1 then
      v_board[v_index + 1] := 1 - v_board[v_index + 1];
    end if;
  end loop;
  return v_board;
end;
$$;

create function private.daily_ranked_failure(p_code text, p_error text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('ok', false, 'code', p_code, 'error', p_error)
$$;

create function public.process_daily_ranked_request(
  p_action text,
  p_ruleset text,
  p_date date default null,
  p_user_id uuid default null,
  p_attempt_id uuid default null,
  p_first_sequence integer default null,
  p_actions jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_today date := (v_now at time zone 'UTC')::date;
  v_date date := coalesce(p_date, v_today);
  v_closes_at timestamptz := ((v_date + 1)::timestamp at time zone 'UTC');
  v_challenge private.daily_ranked_challenges%rowtype;
  v_attempt private.daily_ranked_attempts%rowtype;
  v_meta jsonb;
  v_response jsonb;
  v_status text;
  v_nickname text;
  v_count integer;
  v_next integer;
  v_sequence integer;
  v_action jsonb;
  v_axis text;
  v_index integer;
  v_rows integer;
  v_columns integer;
  v_board integer[];
  v_axes integer;
  v_moves integer;
  v_solved boolean := false;
begin
  if p_action is null or p_action not in ('status', 'start', 'resume', 'append', 'forfeit', 'practice')
      or p_ruleset is null or p_ruleset not in ('full-light', 'half-light') then
    return private.daily_ranked_failure('invalid_payload', 'Invalid Daily request.');
  end if;
  if v_date > v_today or (p_action = 'start' and v_date <> v_today) then
    return private.daily_ranked_failure('wrong_daily_date', 'Ranked starts are available for today only.');
  end if;
  if p_action not in ('status', 'practice') and p_user_id is null then
    return private.daily_ranked_failure('signed_out', 'Sign in to play a ranked Daily.');
  end if;
  if p_action in ('append', 'forfeit') and p_attempt_id is null then
    return private.daily_ranked_failure('invalid_payload', 'A ranked attempt ID is required.');
  end if;

  select * into v_challenge from private.daily_ranked_challenges
    where puzzle_date = v_date and ruleset = p_ruleset;
  if not found then
    return private.daily_ranked_failure('challenge_unavailable', 'This Daily challenge is unavailable.');
  end if;
  v_meta := jsonb_build_object(
    'date', v_date, 'ruleset', p_ruleset, 'size', v_challenge.grid_size,
    'difficulty', v_challenge.difficulty, 'par', v_challenge.par,
    'closesAt', v_closes_at, 'closed', v_now >= v_closes_at
  );
  v_response := jsonb_build_object('ok', true, 'challenge', v_meta, 'attempt', null);

  if p_action = 'practice' then
    return v_response || jsonb_build_object('practice', jsonb_build_object(
      'board', case when v_now >= v_closes_at then v_challenge.board else v_challenge.practice_board end
    ));
  end if;

  if p_action = 'status' then
    select status into v_status from private.daily_ranked_attempts
      where user_id = p_user_id and puzzle_date = v_date and ruleset = p_ruleset;
    if v_status = 'running' and v_now >= v_closes_at then v_status := 'expired'; end if;
    return v_response || jsonb_build_object('attemptStatus', v_status);
  end if;

  if p_action = 'start' then
    select nickname into v_nickname from public.players where user_id = p_user_id;
    if not found then
      return private.daily_ranked_failure('profile_required', 'Choose a leaderboard name before starting Daily.');
    end if;
    v_now := clock_timestamp();
    if v_now >= v_closes_at then
      return private.daily_ranked_failure('wrong_daily_date', 'Ranked starts are available for today only.');
    end if;
    insert into private.daily_ranked_attempts (user_id, puzzle_date, ruleset, nickname, board, started_at)
    values (p_user_id, v_date, p_ruleset, v_nickname, v_challenge.board, v_now)
    on conflict (user_id, puzzle_date, ruleset) do nothing;
  end if;

  select * into v_attempt from private.daily_ranked_attempts
    where user_id = p_user_id and puzzle_date = v_date and ruleset = p_ruleset
    for update;
  if not found or (p_attempt_id is not null and v_attempt.id <> p_attempt_id) then
    return private.daily_ranked_failure('attempt_not_found', 'This ranked Daily attempt was not found.');
  end if;
  v_now := clock_timestamp();
  v_status := v_attempt.status;
  if v_status = 'running' and v_now >= v_closes_at then v_status := 'expired'; end if;

  if p_action = 'forfeit' then
    if v_status = 'running' then
      update private.daily_ranked_attempts set status = 'forfeited', ended_at = v_now
        where id = v_attempt.id returning * into v_attempt;
      v_status := v_attempt.status;
    elsif v_status <> 'forfeited' then
      return private.daily_ranked_failure('attempt_closed', 'This Daily attempt has already ended.');
    end if;
  end if;

  if p_action = 'append' then
    if p_first_sequence is null or p_first_sequence not between 0 and 4096
        or jsonb_typeof(p_actions) is distinct from 'array' then
      return private.daily_ranked_failure('invalid_actions', 'Invalid Daily actions.');
    end if;
    v_count := jsonb_array_length(p_actions);
    if v_count not between 1 and 64 or p_first_sequence + v_count > 4096 then
      return private.daily_ranked_failure('invalid_actions', 'Invalid Daily action count.');
    end if;
    v_next := jsonb_array_length(v_attempt.actions);
    if p_first_sequence > v_next then
      return private.daily_ranked_failure('sequence_conflict', 'Resume to recover your current Daily board.');
    end if;
    v_board := array(select jsonb_array_elements_text(v_attempt.board)::integer);
    v_axes := v_attempt.fold_axes;
    v_moves := v_attempt.moves;
    for v_offset in 0..(v_count - 1) loop
      v_sequence := p_first_sequence + v_offset;
      v_action := p_actions -> v_offset;
      if v_sequence < v_next then
        if (v_attempt.actions -> v_sequence) is distinct from v_action then
          return private.daily_ranked_failure('sequence_conflict', 'Resume to recover your current Daily board.');
        end if;
        continue;
      end if;
      if v_status = 'expired' then
        return private.daily_ranked_failure('attempt_expired', 'This Daily ended at UTC midnight.');
      end if;
      if v_status <> 'running' or v_solved then
        return private.daily_ranked_failure('attempt_closed', 'This Daily attempt has already ended.');
      end if;
      if jsonb_typeof(v_action) is distinct from 'object' then
        return private.daily_ranked_failure('invalid_actions', 'Invalid Daily action.');
      end if;

      if v_action ->> 'type' = 'fold' and p_ruleset = 'half-light' then
        v_axis := v_action ->> 'axis';
        if v_axis not in ('vertical', 'horizontal') or v_axis is null
            or v_action - 'type' - 'axis' <> '{}'::jsonb then
          return private.daily_ranked_failure('invalid_actions', 'Invalid fold action.');
        end if;
        v_axes := v_axes # case when v_axis = 'vertical' then 1 else 2 end;
      elsif v_action ->> 'type' = 'tap'
          and jsonb_typeof(v_action -> 'index') = 'number'
          and v_action ->> 'index' ~ '^[0-9]{1,2}$'
          and v_action - 'type' - 'index' = '{}'::jsonb then
        v_index := (v_action ->> 'index')::integer;
        v_rows := case when (v_axes & 2) <> 0 then (v_challenge.grid_size + 1) / 2 else v_challenge.grid_size end;
        v_columns := case when (v_axes & 1) <> 0 then (v_challenge.grid_size + 1) / 2 else v_challenge.grid_size end;
        if v_index >= v_rows * v_columns then
          return private.daily_ranked_failure('invalid_actions', 'Tap is outside the current board.');
        end if;
        v_board := private.daily_ranked_tap(v_board, v_challenge.grid_size, v_axes, v_index);
        v_moves := v_moves + 1;
      else
        return private.daily_ranked_failure('invalid_actions', 'Invalid Daily action.');
      end if;
      v_solved := v_axes = 0 and not (1 = any(v_board));
      if v_solved and v_moves < v_challenge.par then
        return private.daily_ranked_failure('invalid_par', 'This challenge result could not be verified.');
      end if;
      v_attempt.actions := v_attempt.actions || jsonb_build_array(v_action);
    end loop;
    if p_first_sequence + v_count > v_next then
      update private.daily_ranked_attempts set
        board = to_jsonb(v_board),
        fold_axes = v_axes,
        moves = v_moves,
        actions = v_attempt.actions,
        status = case when v_solved then 'solved' else 'running' end,
        ended_at = case when v_solved then v_now end,
        elapsed_seconds = case when v_solved then floor(extract(epoch from v_now - started_at))::integer end,
        points = case when v_solved then greatest(1, 100 - 10 * (v_moves - v_challenge.par)) end
      where id = v_attempt.id returning * into v_attempt;
      v_status := v_attempt.status;
    end if;
  end if;

  return v_response || jsonb_build_object(
    'challenge', v_meta || jsonb_build_object('closed', clock_timestamp() >= v_closes_at),
    'attempt', jsonb_build_object(
      'id', v_attempt.id, 'status', v_status, 'board', v_attempt.board,
      'orientation', (array['none', 'vertical', 'horizontal', 'both'])[v_attempt.fold_axes + 1],
      'moves', v_attempt.moves, 'nextSequence', jsonb_array_length(v_attempt.actions),
      'startedAt', v_attempt.started_at,
      'elapsedSeconds', coalesce(v_attempt.elapsed_seconds, greatest(0, floor(extract(epoch from
        least(coalesce(v_attempt.ended_at, clock_timestamp()), v_closes_at) - v_attempt.started_at
      ))::integer)),
      'points', v_attempt.points
    )
  );
end;
$$;

revoke all on function public.process_daily_ranked_request(text, text, date, uuid, uuid, integer, jsonb)
  from public, anon, authenticated, service_role;

-- Project only approved ranking fields. Keeping the private identity in the
-- view definition lets Seasons aggregate by account without exposing account IDs.
create view public.daily_ranked_leaderboard
with (security_barrier = true) as
select attempt.ruleset, attempt.puzzle_date, challenge.grid_size, challenge.difficulty,
  attempt.nickname, attempt.moves, challenge.par, attempt.elapsed_seconds,
  rank() over (
    partition by attempt.puzzle_date, attempt.ruleset
    order by attempt.moves, attempt.elapsed_seconds
  ) as rank_position
from private.daily_ranked_attempts as attempt
join private.daily_ranked_challenges as challenge using (puzzle_date, ruleset)
where attempt.status = 'solved';

create view public.daily_ranked_seasons
with (security_barrier = true) as
with ranked_days as (
  select attempt.ruleset, attempt.user_id, attempt.nickname, attempt.puzzle_date, attempt.points,
    to_char(attempt.puzzle_date, 'YYYY-MM') as season,
    attempt.moves = challenge.par as at_par,
    row_number() over (
      partition by date_trunc('month', attempt.puzzle_date::timestamp), attempt.ruleset, attempt.user_id
      order by attempt.points desc, (attempt.moves = challenge.par) desc, attempt.puzzle_date desc
    ) as selected_day
  from private.daily_ranked_attempts as attempt
  join private.daily_ranked_challenges as challenge using (puzzle_date, ruleset)
  where attempt.status = 'solved'
), totals as (
  select ruleset, season, (array_agg(nickname order by puzzle_date desc))[1] as nickname,
    sum(points) as points, count(*) as days_counted, count(*) filter (where at_par) as par_clears
  from ranked_days where selected_day <= 10
  group by ruleset, season, user_id
)
select *, rank() over (partition by ruleset, season order by points desc, par_clears desc) as rank_position
from totals;

-- This intermediate schema supplies migration dependencies only. The launch
-- service publishes its own per-grid leaderboard and has no seasons endpoint.
revoke all on table public.daily_ranked_leaderboard, public.daily_ranked_seasons
  from public, anon, authenticated, service_role;
