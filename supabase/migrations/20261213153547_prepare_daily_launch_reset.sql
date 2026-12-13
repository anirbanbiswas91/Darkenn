-- Installing this migration creates controls only. The owner runs the reset at cutover.
create function private.fence_previous_daily_launch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select from private.daily_launch_state where singleton) then
    raise exception 'This Daily release has ended. Open the current Daily Challenge.' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger fence_previous_daily_attempts before insert or update on public.daily_attempts
for each statement execute function private.fence_previous_daily_launch();
create trigger fence_previous_daily_scores before insert or update on public.daily_scores
for each statement execute function private.fence_previous_daily_launch();
create trigger fence_previous_daily_audit before insert or update on private.daily_score_audit
for each statement execute function private.fence_previous_daily_launch();
create trigger fence_previous_ranked_attempts before insert or update on private.daily_ranked_attempts
for each statement execute function private.fence_previous_daily_launch();

create function private.reset_daily_launch(p_cutover_date date)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_release private.daily_launch_state%rowtype;
  v_scores integer;
  v_attempts integer;
  v_ranked_attempts integer;
  v_audit integer;
  v_profiles integer;
begin
  -- A staged replay must leave any already-open release, results, or new profiles intact.
  perform pg_advisory_xact_lock(34266, 53);
  select * into v_release from private.daily_launch_state where singleton;
  if found then return jsonb_build_object('alreadyReset', true, 'cutoverDate', v_release.cutover_date); end if;
  if p_cutover_date is null or p_cutover_date <> (clock_timestamp() at time zone 'UTC')::date then
    raise exception 'Reset must run on the agreed UTC cutover date.';
  end if;
  if (select count(*) from private.daily_launch_puzzles where puzzle_date = p_cutover_date) <> 9 then
    raise exception 'All nine private launch brackets must be staged before reset.';
  end if;

  lock table public.daily_attempts, public.daily_scores, private.daily_score_audit,
    private.daily_ranked_attempts, public.players in exclusive mode;
  insert into private.daily_launch_state (cutover_date, reset_at) values (p_cutover_date, clock_timestamp());

  delete from public.daily_scores where mode = 'daily';
  get diagnostics v_scores = row_count;
  delete from public.daily_attempts where mode = 'daily';
  get diagnostics v_attempts = row_count;
  delete from private.daily_score_audit;
  get diagnostics v_audit = row_count;
  delete from private.daily_ranked_attempts where ruleset in ('full-light', 'half-light');
  get diagnostics v_ranked_attempts = row_count;
  delete from public.players;
  get diagnostics v_profiles = row_count;

  return jsonb_build_object('alreadyReset', false, 'cutoverDate', p_cutover_date, 'profiles', v_profiles,
    'previousScores', v_scores, 'previousAttempts', v_attempts, 'previousRankedAttempts', v_ranked_attempts, 'auditRows', v_audit);
end;
$$;

create function private.set_daily_launch_open(p_open boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
begin
  if p_open is null then raise exception 'Choose an explicit ranked release state.'; end if;
  if p_open and (select count(*) from private.daily_launch_puzzles where puzzle_date = v_today) <> 9 then
    raise exception 'Cannot open Ranked Daily without all nine current brackets.';
  end if;
  update private.daily_launch_state set ranked_open = p_open where singleton and cutover_date <= v_today;
  if not found then raise exception 'Reset the previous release before opening Ranked Daily.'; end if;
end;
$$;

revoke all on function private.fence_previous_daily_launch(), private.reset_daily_launch(date),
  private.set_daily_launch_open(boolean) from public, anon, authenticated, service_role;
