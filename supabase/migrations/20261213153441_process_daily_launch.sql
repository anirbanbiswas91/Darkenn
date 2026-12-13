create function private.daily_launch_challenge_metadata(
  p_puzzle private.daily_launch_puzzles, p_closes timestamptz, p_now timestamptz
)
returns jsonb
language sql
stable
strict
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_puzzle.id, 'date', p_puzzle.puzzle_date, 'ruleset', p_puzzle.ruleset, 'size', p_puzzle.grid_size,
    'generatorVersion', p_puzzle.generator_version, 'scoringVersion', p_puzzle.scoring_version,
    'closesAt', p_closes, 'closed', p_now >= p_closes
  )
$$;

create function private.daily_launch_score(p_size integer, p_par integer, p_moves integer, p_elapsed integer)
returns integer
language sql
immutable
strict
set search_path = ''
as $$
  select round((array[15000, 22000, 30000, 40000, 50000])[p_size - 3]
    * (p_par::numeric / p_moves) * ln(2::numeric) / ln((p_elapsed::numeric / 1000) + 2))::integer
$$;

create function public.process_daily_launch_request(
  p_action text, p_ruleset text, p_date date default null, p_user_id uuid default null,
  p_attempt_id uuid default null, p_first_sequence integer default null, p_actions jsonb default null,
  p_grid_size integer default null, p_puzzle_id uuid default null, p_generator_version text default null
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
  v_closes timestamptz := (v_date + 1)::timestamp at time zone 'UTC';
  v_grid integer := coalesce(p_grid_size, 4);
  v_entitlement integer := case when p_ruleset = 'half-light' then 0 else v_grid end;
  v_release private.daily_launch_state%rowtype;
  v_puzzle private.daily_launch_puzzles%rowtype;
  v_attempt private.daily_launch_attempts%rowtype;
  v_result private.daily_launch_scores%rowtype;
  v_status text;
  v_sizes integer[];
  v_nickname text;
  v_response jsonb;
  v_metadata jsonb;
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
  v_elapsed integer;
  v_place integer;
  v_solved boolean := false;
begin
  if p_action is null or p_action not in ('status', 'start', 'resume', 'append', 'forfeit', 'practice')
      or p_ruleset is null or p_ruleset not in ('full-light', 'half-light')
      or v_grid < 4 or v_grid > (case when p_ruleset = 'half-light' then 8 else 7 end) then
    return private.daily_ranked_failure('invalid_payload', 'Invalid Daily request.');
  end if;
  if p_action not in ('status', 'practice') and p_user_id is null then
    return private.daily_ranked_failure('signed_out', 'Sign in to play a ranked Daily.');
  end if;
  if p_action in ('append', 'forfeit') and p_attempt_id is null then
    return private.daily_ranked_failure('invalid_payload', 'A ranked attempt ID is required.');
  end if;

  v_response := jsonb_build_object('date', v_date, 'today', v_today, 'serverNow', v_now, 'closesAt', v_closes);
  if v_date > v_today or (p_action = 'start' and v_date <> v_today) then
    return v_response || private.daily_ranked_failure('wrong_daily_date', 'Ranked starts are available for today only.');
  end if;

  if p_action in ('status', 'practice') then
    select * into v_release from private.daily_launch_state where singleton;
  else
    select * into v_release from private.daily_launch_state where singleton for share;
  end if;
  if v_release.cutover_date is null or v_date < v_release.cutover_date then
    return v_response || private.daily_ranked_failure('challenge_unavailable', 'This Daily challenge is unavailable.');
  end if;
  if p_action not in ('status', 'practice') and not v_release.ranked_open then
    return v_response || private.daily_ranked_failure('ranked_closed', 'Ranked Daily is unavailable. You can still practice.');
  end if;

  if p_action in ('status', 'practice', 'start') then
    select * into v_puzzle from private.daily_launch_puzzles
      where puzzle_date = v_date and ruleset = p_ruleset and grid_size = v_grid;
    if p_action = 'status' or v_puzzle.id is null then
      select coalesce(array_agg(grid_size order by grid_size), array[]::integer[]) into v_sizes
        from private.daily_launch_puzzles where puzzle_date = v_date and ruleset = p_ruleset;
      select * into v_attempt from private.daily_launch_attempts
        where user_id = p_user_id and puzzle_date = v_date and ruleset = p_ruleset and entitlement_grid = v_entitlement;
      v_status := case when v_attempt.status = 'running' and v_now >= v_closes then 'expired' else v_attempt.status end;
      v_response := v_response || jsonb_build_object('availableSizes', v_sizes, 'rankedOpen', v_release.ranked_open,
        'attemptSize', v_attempt.grid_size, 'attemptStatus', v_status);
    end if;
    if v_puzzle.id is null then
      return v_response || private.daily_ranked_failure('challenge_unavailable', 'This Daily challenge is unavailable.');
    end if;
    v_metadata := private.daily_launch_challenge_metadata(v_puzzle, v_closes, v_now);
    if p_action = 'status' then
      return v_response || jsonb_build_object('ok', true, 'challenge', v_metadata);
    end if;
    if p_action = 'practice' then
      return v_response || jsonb_build_object('ok', true, 'challenge', v_metadata, 'practice', jsonb_build_object(
        'board', case when v_now >= v_closes then v_puzzle.board else v_puzzle.practice_board end));
    end if;

    if p_puzzle_id is distinct from v_puzzle.id or p_generator_version is distinct from v_puzzle.generator_version then
      return v_response || private.daily_ranked_failure('stale_challenge', 'Refresh the Daily before starting.');
    end if;
    select nickname into v_nickname from public.players where user_id = p_user_id;
    if not found then return private.daily_ranked_failure('profile_required', 'Choose a leaderboard name before starting Daily.'); end if;
    v_now := clock_timestamp();
    if v_now >= v_closes then return private.daily_ranked_failure('wrong_daily_date', 'Ranked starts are available for today only.'); end if;
    insert into private.daily_launch_attempts (puzzle_id, user_id, puzzle_date, ruleset, grid_size, nickname, board, started_at)
    values (v_puzzle.id, p_user_id, v_date, p_ruleset, v_grid, v_nickname, v_puzzle.board, v_now)
    on conflict (user_id, puzzle_date, ruleset, entitlement_grid) do nothing;
  end if;

  select * into v_attempt from private.daily_launch_attempts
    where user_id = p_user_id and puzzle_date = v_date and ruleset = p_ruleset and entitlement_grid = v_entitlement
    for update;
  if not found or (p_attempt_id is not null and v_attempt.id <> p_attempt_id) then
    return private.daily_ranked_failure('attempt_not_found', 'This ranked Daily attempt was not found.');
  end if;
  v_now := clock_timestamp();
  v_status := case when v_attempt.status = 'running' and v_now >= v_closes then 'expired' else v_attempt.status end;
  if p_action = 'start' and v_attempt.grid_size <> v_grid then
    return v_response || private.daily_ranked_failure('attempt_size_locked', 'You already started this Daily at another size.')
      || jsonb_build_object('attemptSize', v_attempt.grid_size, 'attemptStatus', v_status);
  end if;
  select * into strict v_puzzle from private.daily_launch_puzzles where id = v_attempt.puzzle_id;

  if p_action = 'forfeit' then
    if v_status = 'running' then
      update private.daily_launch_attempts set status = 'forfeited', ended_at = v_now where id = v_attempt.id
        returning * into v_attempt;
      v_status := v_attempt.status;
    elsif v_status <> 'forfeited' then
      return private.daily_ranked_failure('attempt_closed', 'This Daily attempt has already ended.');
    end if;
  end if;

  if p_action = 'append' then
    if p_first_sequence is null or p_first_sequence not between 0 and 4096 or jsonb_typeof(p_actions) is distinct from 'array' then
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
      if v_status = 'expired' then return private.daily_ranked_failure('attempt_expired', 'This Daily ended at UTC midnight.'); end if;
      if v_status <> 'running' or v_solved then return private.daily_ranked_failure('attempt_closed', 'This Daily attempt has already ended.'); end if;
      if jsonb_typeof(v_action) is distinct from 'object' then return private.daily_ranked_failure('invalid_actions', 'Invalid Daily action.'); end if;

      if v_action ->> 'type' = 'fold' and p_ruleset = 'half-light' then
        v_axis := v_action ->> 'axis';
        if v_axis is null or v_axis not in ('vertical', 'horizontal') or v_action - 'type' - 'axis' <> '{}'::jsonb then
          return private.daily_ranked_failure('invalid_actions', 'Invalid fold action.');
        end if;
        v_axes := v_axes # case when v_axis = 'vertical' then 1 else 2 end;
      elsif v_action ->> 'type' = 'tap' and jsonb_typeof(v_action -> 'index') = 'number'
          and v_action ->> 'index' ~ '^[0-9]{1,2}$' and v_action - 'type' - 'index' = '{}'::jsonb then
        v_index := (v_action ->> 'index')::integer;
        v_rows := case when (v_axes & 2) <> 0 then (v_puzzle.grid_size + 1) / 2 else v_puzzle.grid_size end;
        v_columns := case when (v_axes & 1) <> 0 then (v_puzzle.grid_size + 1) / 2 else v_puzzle.grid_size end;
        if v_index >= v_rows * v_columns then return private.daily_ranked_failure('invalid_actions', 'Tap is outside the current board.'); end if;
        v_board := private.daily_ranked_tap(v_board, v_puzzle.grid_size, v_axes, v_index);
        v_moves := v_moves + 1;
      else
        return private.daily_ranked_failure('invalid_actions', 'Invalid Daily action.');
      end if;

      v_solved := v_axes = 0 and not (1 = any(v_board));
      if v_solved and v_moves < v_puzzle.par then
        return private.daily_ranked_failure('invalid_par', 'This challenge result could not be verified.');
      end if;
      v_attempt.actions := v_attempt.actions || jsonb_build_array(v_action);
    end loop;
    if p_first_sequence + v_count > v_next then
      update private.daily_launch_attempts set board = to_jsonb(v_board), fold_axes = v_axes,
        moves = v_moves, actions = v_attempt.actions, status = case when v_solved then 'solved' else 'running' end,
        ended_at = case when v_solved then v_now end
      where id = v_attempt.id returning * into v_attempt;
      v_status := v_attempt.status;
      if v_solved then
        v_elapsed := greatest(1, floor(extract(epoch from v_now - v_attempt.started_at) * 1000)::integer);
        insert into private.daily_launch_scores (attempt_id, par, moves, elapsed_ms, score, completed_at)
          values (v_attempt.id, v_puzzle.par, v_moves, v_elapsed,
            private.daily_launch_score(v_puzzle.grid_size, v_puzzle.par, v_moves, v_elapsed), v_now)
          returning * into v_result;
      end if;
    end if;
  end if;

  if v_status = 'solved' and v_result.attempt_id is null then
    select * into strict v_result from private.daily_launch_scores where attempt_id = v_attempt.id;
  end if;
  if v_status = 'solved' then
    select count(*) + 1 into v_place from private.daily_launch_scores as score
      join private.daily_launch_attempts as ranked on ranked.id = score.attempt_id
      where ranked.puzzle_id = v_puzzle.id
        and (score.moves, score.elapsed_ms, score.completed_at, ranked.id)
          < (v_result.moves, v_result.elapsed_ms, v_result.completed_at, v_attempt.id);
  end if;
  v_elapsed := coalesce(v_result.elapsed_ms, greatest(0, floor(extract(epoch from
    least(coalesce(v_attempt.ended_at, clock_timestamp()), v_closes) - v_attempt.started_at
  ) * 1000)::integer));
  v_metadata := private.daily_launch_challenge_metadata(v_puzzle, v_closes, clock_timestamp());
  return v_response || jsonb_build_object('ok', true, 'challenge', v_metadata || jsonb_build_object(
    'boardHash', v_puzzle.board_hash, 'par', v_result.par), 'attempt', jsonb_build_object(
      'id', v_attempt.id, 'status', v_status, 'board', v_attempt.board,
      'orientation', (array['none', 'vertical', 'horizontal', 'both'])[v_attempt.fold_axes + 1],
      'moves', v_attempt.moves, 'nextSequence', jsonb_array_length(v_attempt.actions), 'startedAt', v_attempt.started_at,
      'elapsedMs', v_elapsed, 'elapsedSeconds', v_elapsed / 1000,
      'par', v_result.par, 'score', v_result.score, 'rank', v_place
    ));
end;
$$;

revoke all on function private.daily_launch_challenge_metadata(private.daily_launch_puzzles, timestamptz, timestamptz),
  private.daily_launch_score(integer, integer, integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.process_daily_launch_request(text, text, date, uuid, uuid, integer, jsonb, integer, uuid, text)
  from public, anon, authenticated;
grant execute on function public.process_daily_launch_request(text, text, date, uuid, uuid, integer, jsonb, integer, uuid, text)
  to service_role;
