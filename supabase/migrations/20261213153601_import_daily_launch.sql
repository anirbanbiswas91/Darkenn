create function private.import_daily_launch_schedule(p_bundle jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_key text;
  v_row private.daily_launch_puzzles%rowtype;
  v_existing private.daily_launch_puzzles%rowtype;
  v_added integer := 0;
  v_retained integer := 0;
begin
  if jsonb_typeof(p_bundle -> 'campaignKeys') is distinct from 'array'
      or jsonb_array_length(p_bundle -> 'campaignKeys') = 0
      or jsonb_typeof(p_bundle -> 'rows') is distinct from 'array'
      or jsonb_array_length(p_bundle -> 'rows') = 0 then
    raise exception 'Use a verified private schedule bundle.';
  end if;

  -- Imports share the lock so a batch can be retried without replacing a commitment.
  perform pg_advisory_xact_lock(34266, 53);
  for v_key in select jsonb_array_elements_text(p_bundle -> 'campaignKeys') loop
    insert into private.daily_launch_board_keys (canonical_key, pool) values (v_key, 'campaign')
      on conflict (canonical_key) do nothing;
    if not exists (select from private.daily_launch_board_keys where canonical_key = v_key and pool = 'campaign') then
      raise unique_violation using message = 'The campaign overlaps a committed Daily board';
    end if;
  end loop;

  for v_row in select * from jsonb_populate_recordset(null::private.daily_launch_puzzles, p_bundle -> 'rows') loop
    select * into v_existing from private.daily_launch_puzzles
      where puzzle_date = v_row.puzzle_date and ruleset = v_row.ruleset and grid_size = v_row.grid_size;
    if found then
      if (v_existing.generator_version, v_existing.scoring_version, v_existing.policy_version,
          v_existing.catalogue_version, v_existing.par, v_existing.selection_source, v_existing.metrics,
          v_existing.board, v_existing.practice_board)
          is distinct from (v_row.generator_version, v_row.scoring_version, v_row.policy_version,
          v_row.catalogue_version, v_row.par, v_row.selection_source, v_row.metrics, v_row.board, v_row.practice_board) then
        raise exception 'Schedule attempts to replace a committed Daily puzzle';
      end if;
      v_retained := v_retained + 1;
    else
      insert into private.daily_launch_puzzles (puzzle_date, ruleset, grid_size, generator_version,
        scoring_version, policy_version, catalogue_version, par, selection_source, metrics, board, practice_board)
      values (v_row.puzzle_date, v_row.ruleset, v_row.grid_size, v_row.generator_version,
        v_row.scoring_version, v_row.policy_version, v_row.catalogue_version, v_row.par, v_row.selection_source,
        v_row.metrics, v_row.board, v_row.practice_board);
      v_added := v_added + 1;
    end if;
  end loop;
  return jsonb_build_object('added', v_added, 'retained', v_retained);
end;
$$;

revoke all on function private.import_daily_launch_schedule(jsonb) from public, anon, authenticated, service_role;

create function private.daily_launch_coverage(p_date date, p_days integer default 14)
returns table (ruleset text, grid_size integer, first_missing date)
language sql
stable
set search_path = ''
as $$
  select bracket.style, bracket.size, min(p_date + day.offset_days)
  from (values ('full-light', 4), ('full-light', 5), ('full-light', 6), ('full-light', 7),
    ('half-light', 4), ('half-light', 5), ('half-light', 6), ('half-light', 7), ('half-light', 8)) as bracket(style, size)
  cross join generate_series(0, greatest(0, least(p_days, 365)) - 1) as day(offset_days)
  where not exists (select from private.daily_launch_puzzles as puzzle
    where puzzle.ruleset = bracket.style and puzzle.grid_size = bracket.size
      and puzzle.puzzle_date = p_date + day.offset_days)
  group by bracket.style, bracket.size
$$;

revoke all on function private.daily_launch_coverage(date, integer) from public, anon, authenticated, service_role;
