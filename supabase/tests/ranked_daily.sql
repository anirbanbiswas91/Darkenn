-- Run against an empty local test database with migrations applied.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/ranked_daily.sql
begin;

do $$
declare
  player uuid := '00000000-0000-0000-0000-000000000001';
  another uuid := '00000000-0000-0000-0000-000000000002';
  large_player uuid := '00000000-0000-0000-0000-000000000003';
  today date := (clock_timestamp() at time zone 'UTC')::date;
  month_start date := (date_trunc('month', today::timestamp) - interval '1 month')::date;
  dark jsonb := '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]';
  full_board jsonb := '[1,1,0,0,1,0,0,0,0,0,0,0,0,0,0,0]';
  half_board jsonb := '[0,0,0,0,0,1,1,0,0,1,1,0,0,0,0,0]';
  full_practice jsonb := '[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]';
  half_practice jsonb := '[1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0]';
  large_board integer[] := array_fill(0, array[25]);
  large_practice jsonb := '[1,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0]';
  old_board jsonb := '[1,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0]';
  old_practice jsonb := '[1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0]';
  full_attempt uuid;
  half_attempt uuid;
  large_attempt uuid;
  old_attempt uuid;
  fixture_date date;
  response jsonb;
  board jsonb;
  practice_board jsonb;
  score integer;
begin
  insert into auth.users (id) values (player), (another), (large_player);
  insert into public.players (user_id, nickname)
    values (player, 'RankedTest'), (another, 'OtherTest'), (large_player, 'LargeTest');
  large_board := private.daily_ranked_tap(large_board, 5, 0, 24);
  large_board := private.daily_ranked_tap(large_board, 5, 1, 10);
  large_board := private.daily_ranked_tap(large_board, 5, 2, 4);
  large_board := private.daily_ranked_tap(large_board, 5, 3, 0);
  large_board := private.daily_ranked_tap(large_board, 5, 3, 7);
  insert into private.daily_ranked_challenges
    (puzzle_date, ruleset, grid_size, difficulty, par, board, canonical_key, practice_board)
  values
    (today, 'full-light', 4, 'medium', 1, full_board, private.daily_ranked_canonical(full_board, 4), full_practice),
    (today, 'half-light', 4, 'medium', 3, half_board, private.daily_ranked_canonical(half_board, 4), half_practice),
    (today, 'half-light', 5, 'medium', 5, to_jsonb(large_board),
      private.daily_ranked_canonical(to_jsonb(large_board), 5), large_practice),
    (today - 1, 'full-light', 4, 'medium', 2, old_board, private.daily_ranked_canonical(old_board, 4), old_practice);

  assert not has_table_privilege('anon', 'private.daily_ranked_challenges', 'SELECT');
  assert not has_table_privilege('authenticated', 'private.daily_ranked_attempts', 'INSERT');
  assert not has_column_privilege('anon', 'public.daily_ranked_leaderboard', 'score', 'SELECT');
  assert not has_column_privilege('authenticated', 'public.daily_ranked_leaderboard', 'score', 'SELECT');
  assert has_column_privilege('anon', 'public.daily_launch_leaderboard', 'score', 'SELECT');
  assert has_column_privilege('authenticated', 'public.daily_launch_leaderboard', 'score', 'SELECT');
  assert not has_function_privilege('authenticated',
    'public.process_daily_ranked_request(text,text,date,uuid,uuid,integer,jsonb,integer)', 'EXECUTE');
  begin
    insert into private.daily_ranked_challenges
      (puzzle_date, ruleset, grid_size, difficulty, par, board, canonical_key, practice_board)
    values (today + 1, 'full-light', 4, 'medium', 3, full_practice,
      private.daily_ranked_canonical(full_practice, 4), '[1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0]');
    raise exception 'A previous practice board was accepted for ranking';
  exception when unique_violation then
    null;
  end;

  response := public.process_daily_ranked_request('status', 'half-light', today, player);
  assert response -> 'attempt' = 'null'::jsonb and response -> 'attemptStatus' = 'null'::jsonb;
  assert response -> 'attemptSize' = 'null'::jsonb and response -> 'availableSizes' = '[4,5]'::jsonb;
  assert response ->> 'date' = today::text and (response ->> 'serverNow')::timestamptz <= clock_timestamp();
  assert not (response::text like '%"board"%');
  assert response -> 'challenge' -> 'closed' = 'false'::jsonb;
  response := public.process_daily_ranked_request('status', 'half-light', today, player, p_grid_size => 8);
  assert response ->> 'code' = 'challenge_unavailable' and response -> 'availableSizes' = '[4,5]'::jsonb;
  assert not (response::text like '%"board"%');
  response := public.process_daily_ranked_request('status', 'half-light', today + 1, p_grid_size => 5);
  assert response ->> 'code' = 'wrong_daily_date' and not (response ? 'availableSizes');
  response := public.process_daily_ranked_request('practice', 'full-light', today);
  assert response -> 'practice' -> 'board' = full_practice;
  response := public.process_daily_ranked_request('practice', 'full-light', today - 1);
  assert response -> 'practice' -> 'board' = old_board;
  assert response -> 'challenge' -> 'closed' = 'true'::jsonb;
  insert into private.daily_ranked_attempts (user_id, puzzle_date, ruleset, grid_size, nickname, board, started_at)
    values (player, today - 1, 'full-light', 4, 'RankedTest', old_board,
      ((today - 1)::timestamp at time zone 'UTC') + interval '1 hour') returning id into old_attempt;
  response := public.process_daily_ranked_request('append', 'full-light', today - 1, player,
    old_attempt, 0, '[{"type":"tap","index":0}]');
  assert response ->> 'code' = 'attempt_expired';

  response := public.process_daily_ranked_request('start', 'full-light', today, player);
  full_attempt := (response -> 'attempt' ->> 'id')::uuid;
  assert response -> 'attempt' -> 'board' = full_board;
  assert full_attempt = (public.process_daily_ranked_request('start', 'full-light', today, player) -> 'attempt' ->> 'id')::uuid;
  response := public.process_daily_ranked_request('append', 'full-light', today, another,
    full_attempt, 0, '[{"type":"tap","index":0}]');
  assert response ->> 'code' = 'attempt_not_found';
  response := public.process_daily_ranked_request('append', 'full-light', today, player,
    full_attempt, 0, '[{"type":"tap","index":0}]');
  assert response -> 'attempt' ->> 'status' = 'solved';
  assert response -> 'attempt' ->> 'points' = '100';
  assert response = public.process_daily_ranked_request('append', 'full-light', today, player,
    full_attempt, 0, '[{"type":"tap","index":0}]');

  response := public.process_daily_ranked_request('start', 'half-light', today, player);
  half_attempt := (response -> 'attempt' ->> 'id')::uuid;
  response := public.process_daily_ranked_request('start', 'half-light', today, player, p_grid_size => 5);
  assert response ->> 'code' = 'attempt_size_locked' and response -> 'attemptSize' = '4'::jsonb;
  assert not (response::text like '%"board"%');
  response := public.process_daily_ranked_request('status', 'half-light', today, player, p_grid_size => 5);
  assert response -> 'challenge' -> 'size' = '5'::jsonb and response -> 'attemptSize' = '4'::jsonb;
  assert response ->> 'attemptStatus' = 'running' and not (response::text like '%"board"%');
  response := public.process_daily_ranked_request('practice', 'half-light', today, p_grid_size => 5);
  assert response -> 'challenge' -> 'size' = '5'::jsonb and response -> 'practice' -> 'board' = large_practice;
  response := public.process_daily_ranked_request('append', 'half-light', today, player, half_attempt, 0,
    '[{"type":"fold","axis":"vertical"},{"type":"tap","index":8}]');
  assert response ->> 'code' = 'invalid_actions';
  response := public.process_daily_ranked_request('resume', 'half-light', today, player, p_grid_size => 5);
  assert response -> 'challenge' -> 'size' = '4'::jsonb and response -> 'attempt' -> 'board' = half_board;
  assert response -> 'attempt' ->> 'nextSequence' = '0';
  response := public.process_daily_ranked_request('append', 'half-light', today, player, half_attempt, 0,
    '[{"type":"fold","axis":"vertical"},{"type":"fold","axis":"horizontal"},
      {"type":"tap","index":0},{"type":"tap","index":1},{"type":"tap","index":2}]');
  assert response -> 'attempt' ->> 'orientation' = 'both';
  assert response -> 'attempt' -> 'board' = dark;
  assert response -> 'attempt' ->> 'status' = 'running';
  response := public.process_daily_ranked_request('append', 'half-light', today, player, half_attempt, 5,
    '[{"type":"fold","axis":"horizontal"},{"type":"fold","axis":"vertical"}]');
  assert response -> 'attempt' ->> 'status' = 'solved';
  assert response -> 'attempt' ->> 'moves' = '3';
  assert response -> 'attempt' ->> 'points' = '100';

  response := public.process_daily_ranked_request('start', 'full-light', today, another);
  full_attempt := (response -> 'attempt' ->> 'id')::uuid;
  response := public.process_daily_ranked_request('append', 'full-light', today, another, full_attempt, 0,
    '[{"type":"tap","index":1},{"type":"tap","index":1},{"type":"tap","index":0}]');
  assert response -> 'attempt' ->> 'points' = '80';

  response := public.process_daily_ranked_request('start', 'half-light', today, large_player, p_grid_size => 5);
  large_attempt := (response -> 'attempt' ->> 'id')::uuid;
  assert response -> 'challenge' -> 'size' = '5'::jsonb and response -> 'attempt' -> 'board' = to_jsonb(large_board);
  response := public.process_daily_ranked_request('append', 'half-light', today, large_player, large_attempt, 0,
    '[{"type":"tap","index":24},{"type":"fold","axis":"vertical"},{"type":"tap","index":10},
      {"type":"fold","axis":"vertical"},{"type":"fold","axis":"horizontal"},{"type":"tap","index":4},
      {"type":"fold","axis":"vertical"},{"type":"tap","index":0},{"type":"tap","index":7},
      {"type":"fold","axis":"horizontal"},{"type":"fold","axis":"vertical"}]', p_grid_size => 4);
  assert response -> 'challenge' -> 'size' = '5'::jsonb;
  assert response -> 'attempt' ->> 'status' = 'solved' and response -> 'attempt' ->> 'points' = '100';

  response := public.process_daily_ranked_request('start', 'half-light', today, another);
  half_attempt := (response -> 'attempt' ->> 'id')::uuid;
  response := public.process_daily_ranked_request('append', 'half-light', today, another, half_attempt, 0,
    '[{"type":"tap","index":0},{"type":"tap","index":0},
      {"type":"fold","axis":"vertical"},{"type":"fold","axis":"horizontal"},
      {"type":"tap","index":0},{"type":"tap","index":1},{"type":"tap","index":2},
      {"type":"fold","axis":"horizontal"},{"type":"fold","axis":"vertical"}]');
  assert response -> 'attempt' ->> 'points' = '80';

  assert (select count(*) from public.daily_ranked_leaderboard as results
    where puzzle_date = today and nickname = 'RankedTest' and rank_position = 1 and results.score = 100) = 2;
  assert (select count(*) from public.daily_ranked_leaderboard as results
    where puzzle_date = today and nickname = 'OtherTest' and rank_position = 2 and results.score = 80) = 2;
  assert (select count(*) from public.daily_ranked_leaderboard as results
    where puzzle_date = today and ruleset = 'half-light' and rank_position = 1 and results.score = 100) = 2;

  for i in 1..12 loop
    fixture_date := month_start + i;
    select jsonb_agg(case when n <= i then 1 else 0 end order by n),
      jsonb_agg(case when n <= i + 20 then 1 else 0 end order by n)
      into board, practice_board from generate_series(1, 49) as cells(n);
    insert into private.daily_ranked_challenges
      (puzzle_date, ruleset, grid_size, difficulty, par, board, canonical_key, practice_board)
    values (fixture_date, 'full-light', 7, 'medium', 4, board,
      private.daily_ranked_canonical(board, 7), practice_board);
    score := case when i <= 10 then 100 else 80 end;
    insert into private.daily_ranked_attempts
      (user_id, puzzle_date, ruleset, grid_size, nickname, board, status, started_at, ended_at, elapsed_seconds, moves, points)
    values (player, fixture_date, 'full-light', 7, 'RankedTest', to_jsonb(array_fill(0, array[49])), 'solved',
      fixture_date::timestamp at time zone 'UTC', fixture_date::timestamp at time zone 'UTC' + interval '30 seconds',
      30, case when i <= 10 then 4 else 6 end, score);
  end loop;

  assert exists (
    select from public.daily_ranked_seasons
    where season = to_char(month_start, 'YYYY-MM') and ruleset = 'full-light' and nickname = 'RankedTest'
      and points = 1000 and days_counted = 10 and par_clears = 10 and rank_position = 1
  );
end;
$$;

rollback;
