# Daily Completion Transport Contract

This document defines the boundary between Darkenn's local Daily run state and
the untrusted payload a future Supabase Edge Function may receive.

## Timing boundaries

- Casual timing begins on the first valid tile press.
- Daily timing begins only after the hidden board's reveal has been durably
  consumed and the run enters `running`.
- On solve, the performance timer is stopped and sampled before stats,
  animation, sound, or the win modal.
- On forfeit, the performance timer is stopped and sampled before the run leaves
  `running`.
- `performance.now()` elapsed milliseconds are the authoritative client
  duration.
- `Date.now()` is used only for wall-clock audit fields such as `runStartedAt`
  and `runEndedAt`.
- Rendering ticks are display updates only. A throttled background tab does not
  change the elapsed-time calculation.

## Local completion

`src/dailyCompletion.js` builds and validates a camelCase local completion. It
contains:

- full Daily identity
- ordered move sequence
- move count
- rounded elapsed milliseconds
- local assistance and practice gates
- wall-clock audit timestamps

The local completion is valid only when:

- the run status is `solved`
- the Daily identity is structurally valid
- every move index is within the board
- `moves === moveSequence.length`
- elapsed milliseconds are a non-negative integer
- run end is not before run start
- an eligible run is neither practice nor assisted

A forfeit or running state cannot produce a valid completion.

## Submission readiness

Local validity does not mean submission readiness. An official submission
candidate additionally requires:

- local leaderboard eligibility
- a non-practice run
- a non-empty server-issued `attemptId`

No server attempt service exists yet, so the live client intentionally produces
no submit-ready candidate. Sprint R6 will supply the attempt identifier.

## Canonical network DTO

The future network boundary is exactly:

```json
{
  "mode": "daily",
  "puzzle_key": "2026-06-10",
  "generator_version": "daily-v1",
  "grid_size": 5,
  "difficulty": "hard",
  "move_sequence": [12, 7, 18],
  "time_ms": 42370,
  "attempt_id": "server-issued-id"
}
```

Do not add these as authoritative input:

- client score
- client rank
- client solved state
- client minimum moves
- client leaderboard eligibility
- client hint or solver flags

The server must reconstruct the frozen Daily puzzle, replay the sequence, verify
the solved state, derive the move count, calculate ranking values, and enforce
attempt eligibility itself.
