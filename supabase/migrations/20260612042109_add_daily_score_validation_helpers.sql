alter table public.daily_scores
  add column if not exists submission_signature text;

update public.daily_scores
set submission_signature = 'legacy-' || id::text
where submission_signature is null;

alter table public.daily_scores
  alter column submission_signature set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'daily_scores_submission_signature_check'
      and conrelid = 'public.daily_scores'::regclass
  ) then
    alter table public.daily_scores
      add constraint daily_scores_submission_signature_check
      check (length(submission_signature) > 0);
  end if;
end $$;

create or replace function public.write_daily_score_audit(
  p_attempt_id uuid,
  p_user_id uuid,
  p_mode text,
  p_puzzle_key date,
  p_grid_size integer,
  p_difficulty text,
  p_generator_version text,
  p_accepted boolean,
  p_rejection_code text,
  p_rejection_details jsonb,
  p_validation_version text
)
returns void
language plpgsql
security invoker
set search_path = private, public
as $$
begin
  insert into private.daily_score_audit (
    attempt_id,
    user_id,
    mode,
    puzzle_key,
    grid_size,
    difficulty,
    generator_version,
    accepted,
    rejection_code,
    rejection_details,
    validation_version
  )
  values (
    p_attempt_id,
    p_user_id,
    p_mode,
    p_puzzle_key,
    p_grid_size,
    p_difficulty,
    p_generator_version,
    p_accepted,
    p_rejection_code,
    coalesce(p_rejection_details, '{}'::jsonb),
    p_validation_version
  );
end;
$$;

revoke all on function public.write_daily_score_audit(
  uuid,
  uuid,
  text,
  date,
  integer,
  text,
  text,
  boolean,
  text,
  jsonb,
  text
) from public;

revoke all on function public.write_daily_score_audit(
  uuid,
  uuid,
  text,
  date,
  integer,
  text,
  text,
  boolean,
  text,
  jsonb,
  text
) from anon;

revoke all on function public.write_daily_score_audit(
  uuid,
  uuid,
  text,
  date,
  integer,
  text,
  text,
  boolean,
  text,
  jsonb,
  text
) from authenticated;

grant execute on function public.write_daily_score_audit(
  uuid,
  uuid,
  text,
  date,
  integer,
  text,
  text,
  boolean,
  text,
  jsonb,
  text
) to service_role;

comment on column public.daily_scores.submission_signature is
  'Server-computed hash of the accepted authoritative submission payload. Not exposed in public.daily_leaderboard.';

comment on function public.write_daily_score_audit(
  uuid,
  uuid,
  text,
  date,
  integer,
  text,
  text,
  boolean,
  text,
  jsonb,
  text
) is
  'Service-role-only helper for writing private Daily validation audit rows from Edge Functions.';
