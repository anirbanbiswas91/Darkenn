-- Preserve existing attempts while making each scheduled board a size bracket.
alter table private.daily_ranked_attempts add column grid_size integer;

update private.daily_ranked_attempts as attempt
set grid_size = challenge.grid_size
from private.daily_ranked_challenges as challenge
where attempt.puzzle_date = challenge.puzzle_date and attempt.ruleset = challenge.ruleset;

alter table private.daily_ranked_attempts
  alter column grid_size set not null,
  drop constraint daily_ranked_attempts_puzzle_date_ruleset_fkey;

alter table private.daily_ranked_challenges
  drop constraint daily_ranked_challenges_pkey,
  drop constraint daily_ranked_challenges_grid_size_check,
  drop constraint daily_ranked_challenges_check1,
  add primary key (puzzle_date, ruleset, grid_size),
  add constraint daily_ranked_bracket_check check (
    (ruleset = 'full-light' and grid_size between 4 and 7)
    or (ruleset = 'half-light' and case grid_size
      when 4 then par between 3 and 5
      when 5 then par = 5
      when 6 then par = 5
      when 7 then par = 6
      when 8 then par = 7
      else false
    end)
  );

create unique index daily_ranked_full_light_date_idx
  on private.daily_ranked_challenges (puzzle_date) where ruleset = 'full-light';

alter table private.daily_ranked_attempts
  add foreign key (puzzle_date, ruleset, grid_size)
    references private.daily_ranked_challenges (puzzle_date, ruleset, grid_size);

create function private.daily_ranked_challenge_metadata(
  p_challenge private.daily_ranked_challenges, p_closes_at timestamptz, p_now timestamptz
)
returns jsonb
language sql
stable
strict
set search_path = ''
as $$
  select jsonb_build_object(
    'date', p_challenge.puzzle_date, 'ruleset', p_challenge.ruleset, 'size', p_challenge.grid_size,
    'difficulty', p_challenge.difficulty, 'par', p_challenge.par,
    'closesAt', p_closes_at, 'closed', p_now >= p_closes_at
  )
$$;

-- Install one signature so old seven-argument invocations use the new parameter's default.
drop function public.process_daily_ranked_request(text, text, date, uuid, uuid, integer, jsonb);

create function public.process_daily_ranked_request(
  p_action text,
  p_ruleset text,
  p_date date default null,
  p_user_id uuid default null,
  p_attempt_id uuid default null,
  p_first_sequence integer default null,
  p_actions jsonb default null,
  p_grid_size integer default null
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
  v_requested_size integer := case when p_ruleset = 'half-light' then coalesce(p_grid_size, 4) end;
  v_sizes integer[];
  v_attempt_size integer;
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
      or p_ruleset is null or p_ruleset not in ('full-light', 'half-light')
      or (p_grid_size is not null and (p_ruleset <> 'half-light' or p_grid_size not between 4 and 8)) then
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

  v_response := jsonb_build_object('date', v_date, 'closesAt', v_closes_at, 'attempt', null);

  if p_action in ('status', 'practice', 'start') then
    select * into v_challenge from private.daily_ranked_challenges
      where puzzle_date = v_date and ruleset = p_ruleset
        and (p_ruleset = 'full-light' or grid_size = v_requested_size);

    if p_action = 'status' or v_challenge.grid_size is null then
      select coalesce(array_agg(grid_size order by grid_size), array[]::integer[]) into v_sizes
        from private.daily_ranked_challenges where puzzle_date = v_date and ruleset = p_ruleset;
      select grid_size, status into v_attempt_size, v_status from private.daily_ranked_attempts
        where user_id = p_user_id and puzzle_date = v_date and ruleset = p_ruleset;
      if v_status = 'running' and v_now >= v_closes_at then v_status := 'expired'; end if;
      v_response := v_response || jsonb_build_object(
        'serverNow', v_now, 'availableSizes', v_sizes, 'attemptSize', v_attempt_size, 'attemptStatus', v_status
      );
    end if;

    if v_challenge.grid_size is null then
      return v_response || private.daily_ranked_failure('challenge_unavailable', 'This Daily challenge is unavailable.');
    end if;
    if p_action = 'status' then
      return v_response || jsonb_build_object(
        'ok', true, 'challenge', private.daily_ranked_challenge_metadata(v_challenge, v_closes_at, v_now)
      );
    end if;
    if p_action = 'practice' then
      return v_response || jsonb_build_object(
        'ok', true, 'challenge', private.daily_ranked_challenge_metadata(v_challenge, v_closes_at, v_now),
        'practice', jsonb_build_object(
          'board', case when v_now >= v_closes_at then v_challenge.board else v_challenge.practice_board end
        )
      );
    end if;

    select nickname into v_nickname from public.players where user_id = p_user_id;
    if not found then
      return private.daily_ranked_failure('profile_required', 'Choose a leaderboard name before starting Daily.');
    end if;
    v_now := clock_timestamp();
    if v_now >= v_closes_at then
      return private.daily_ranked_failure('wrong_daily_date', 'Ranked starts are available for today only.');
    end if;
    insert into private.daily_ranked_attempts (user_id, puzzle_date, ruleset, grid_size, nickname, board, started_at)
    values (p_user_id, v_date, p_ruleset, v_challenge.grid_size, v_nickname, v_challenge.board, v_now)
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

  -- The unique per-style attempt wins even when two starts request different sizes.
  if p_action = 'start' and p_ruleset = 'half-light' and v_attempt.grid_size <> v_requested_size then
    return v_response || private.daily_ranked_failure('attempt_size_locked', 'You already started this Daily at another size.')
      || jsonb_build_object('attemptSize', v_attempt.grid_size, 'attemptStatus', v_status);
  end if;
  select * into strict v_challenge from private.daily_ranked_challenges
    where puzzle_date = v_date and ruleset = p_ruleset and grid_size = v_attempt.grid_size;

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
    'ok', true, 'challenge', private.daily_ranked_challenge_metadata(v_challenge, v_closes_at, clock_timestamp()),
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

revoke all on function public.process_daily_ranked_request(text, text, date, uuid, uuid, integer, jsonb, integer)
  from public, anon, authenticated, service_role;

create or replace view public.daily_ranked_leaderboard
with (security_barrier = true) as
select attempt.ruleset, attempt.puzzle_date, challenge.grid_size, challenge.difficulty,
  attempt.nickname, attempt.moves, challenge.par, attempt.elapsed_seconds,
  rank() over (
    partition by attempt.puzzle_date, attempt.ruleset, attempt.grid_size
    order by attempt.moves, attempt.elapsed_seconds
  ) as rank_position,
  attempt.points as score
from private.daily_ranked_attempts as attempt
join private.daily_ranked_challenges as challenge using (puzzle_date, ruleset, grid_size)
where attempt.status = 'solved';

create or replace view public.daily_ranked_seasons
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
  join private.daily_ranked_challenges as challenge using (puzzle_date, ruleset, grid_size)
  where attempt.status = 'solved'
), totals as (
  select ruleset, season, (array_agg(nickname order by puzzle_date desc))[1] as nickname,
    sum(points) as points, count(*) as days_counted, count(*) filter (where at_par) as par_clears
  from ranked_days where selected_day <= 10
  group by ruleset, season, user_id
)
select *, rank() over (partition by ruleset, season order by points desc, par_clears desc) as rank_position
from totals;
