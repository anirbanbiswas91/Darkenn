-- Publish the verified score already recorded at the finish of either ruleset.
create or replace view public.daily_ranked_leaderboard
with (security_barrier = true) as
select attempt.ruleset, attempt.puzzle_date, challenge.grid_size, challenge.difficulty,
  attempt.nickname, attempt.moves, challenge.par, attempt.elapsed_seconds,
  rank() over (
    partition by attempt.puzzle_date, attempt.ruleset
    order by attempt.moves, attempt.elapsed_seconds
  ) as rank_position,
  attempt.points as score
from private.daily_ranked_attempts as attempt
join private.daily_ranked_challenges as challenge using (puzzle_date, ruleset)
where attempt.status = 'solved';
