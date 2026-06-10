# Repo Current State

> The source of truth for what exists in the checked-out code. Product intentions belong in the
> design documents; unfinished work belongs in Tickets.md.

_Last verified: 2026-06-10 on `feature/daily-leaderboard-release-v2` at the Sprint 0 baseline._

## Release status

Darkenn has two distinct states that must not be confused:

- **Production `main`** is the shipped Casual game. It does not expose Daily Challenge or a real
  Global Leaderboard.
- **`feature/daily-leaderboard-release-v2`** contains the unreleased Daily client through local
  Sprint 4 completion. It is the long-lived integration branch for the future combined Daily +
  Global Leaderboard release.

The release branch must remain draft and must not be merged to production until Google OAuth,
server-side attempt commitment, score validation, and the real leaderboard are complete.

## Stack and deployment

- Frontend: vanilla HTML, CSS, and native ES modules.
- No framework, bundler, runtime npm dependencies, or build command.
- Run locally with:

  ```bash
  python -m http.server 8000 --bind 127.0.0.1
  ```

- Cloudflare serves the repository as static assets.
- A push to `main` can deploy production, so feature branches must not be pushed or merged directly
  into `main`.

## Production Casual features

The following behavior is shipped on `main` and remains present on the release branch:

- Cell presses toggle the selected cell and its four orthogonal neighbours.
- Grid sizes 3x3 through 7x7 and Easy, Medium, Hard, Expert difficulties.
- Random, guaranteed-solvable Casual puzzle generation.
- GF(2) solver, minimum-move calculation, and hints.
- Casual timer starts on the first valid tile press.
- Local best moves, best time, and total solved.
- First Light three-step onboarding.
- Ritual menu and About Darkenn dialog.
- Sound effects and persisted mute preference.
- Ink-bloom win transition and win modal.
- Casual result sharing.
- Keyboard, ARIA, mobile, and reduced-motion behavior.

## Unreleased Daily client on this branch

### Mode and lifecycle

`src/main.js` coordinates:

```text
Casual
Daily idle -> Daily running -> Daily solved
                         \-> Daily forfeited
```

- Casual remains the default.
- Daily mode uses a segmented Casual/Daily control.
- First Light owns the board on a first visit; Daily controls remain hidden until onboarding exits.
- Entering Daily from 3x3 or 4x4 Easy moves the setup to 4x4 Medium.
- During a running Daily, setup changes and switching to Casual require forfeit confirmation.
- Hints are unavailable during Daily.

### Hidden reveal

- The Daily board is covered before Start Challenge.
- Start Challenge commits the in-memory attempt, reveals the board, and starts the timer.
- The board cannot be clicked while Daily is idle.

This is only a client-side gate. Google sign-in and server-side attempt commitment have not been
implemented.

### Deterministic puzzle generation

`src/dailyPuzzleGenerator.js` creates the same puzzle for the same identity:

```text
puzzle_key + grid_size + difficulty + generator_version
```

Current seed:

```text
darkenn-daily-v1:${puzzleKey}:${gridSize}:${difficulty}
```

Current generator version:

```text
daily-v1
```

The module uses a dependency-free `djb2` hash and `mulberry32` PRNG, applies deterministic unique
source moves to an all-off board, and produces a solvable puzzle. Casual generation remains random.

### Millisecond timer

`src/timer.js` now uses `performance.now()` internally.

- Casual still starts on the first tile press and displays `mm:ss`.
- Daily starts on reveal.
- `getMs()` supplies the completion time.
- Daily win details can use `formatTimeMs()` such as `42.37s`.

The browser measurement is precise client timing, not server proof.

### Move sequence and completion

Every valid Daily tile press is appended to `state.moveSequence`.

On a Daily solve, `src/dailyResult.js#buildDailyCompletion()` creates:

```js
{
  mode: "daily",
  generatorVersion,
  puzzleKey,
  gridSize,
  difficulty,
  moves,
  timeMs,
  usedHint,
  usedSolver,
  moveSequence,
  completedAt,
}
```

This object is local preparation for a future Edge Function. It is not submitted anywhere.

### Local Daily results

`src/dailyResult.js` stores one record per date and bracket:

```text
darkenn:daily:v1:${puzzleKey}:${gridSize}:${difficulty}
```

Stored records track:

- completed status
- attempt count
- best clean moves
- best clean time in milliseconds
- completion timestamp

Local Daily records are separate from Casual personal statistics.

## Known Daily correctness gap

First-reveal eligibility currently uses the module-level `committedDailyKeys` Set in `src/main.js`.
That Set is lost on reload.

Consequences:

- A refresh can make an already revealed Daily bracket appear eligible again.
- Local completion persistence does not currently persist reveal consumption.

This is the next planned sprint. Until it is fixed, the Daily client is not release-ready.

## Global Leaderboard state

The Global Leaderboard is not implemented.

- `index.html` contains a `SOON` placeholder.
- `src/ui.js#renderLeaderboard()` creates skeleton rows only.
- No leaderboard data is fetched.
- No score is submitted.
- No Google OAuth exists.
- No Supabase schema, RLS policy, or Edge Function exists in the active path.

The final product will expose public leaderboard reads but require Google sign-in before revealing an
official Daily board.

## Obsolete dormant leaderboard scaffolding

The following files are retained only as historical scaffolding and must not be extended or wired:

- `src/supabase.js`
- `src/scoreSubmission.js`

They target the superseded design:

- generic `scores` table
- integer `time_secs`
- Casual-compatible submissions
- client-computed score
- no Daily puzzle identity
- no server-side replay validation

The replacement architecture will use:

- Google OAuth through Supabase Auth
- `players`, `daily_attempts`, and `daily_scores`
- millisecond `time_ms`
- Daily identity including generator version
- Edge Functions for attempt commitment and score validation
- direct client writes denied by RLS

Do not paste credentials into the old files. Service-role credentials must never appear in browser
code.

## State shape

`createInitialState()` currently includes:

```text
gridSize, difficulty, board, initialBoard, moves, started, solved,
hintIndex, usedHint, timerSeconds, timerMs, generatedMoveCount,
solutionMoves, solutionMoveCount, initialSolutionMoveCount,
bestMoves, bestTimes, totalSolved,
gameMode, challengeStarted, challengeStartedAt, usedSolver,
leaderboardEligible, puzzleKey, dailyStatus, dailyAttemptCommitted,
runStartedAt, runEndedAt, moveSequence, dailyResult,
lastDailyCompletion
```

## Active localStorage keys

| Key | Owner | Meaning |
|---|---|---|
| `darkenn_best_moves` | `storage.js` | Casual best moves by bracket |
| `darkenn_best_times` | `storage.js` | Casual best seconds by bracket |
| `darkenn_total_solved` | `storage.js` | Casual lifetime solved count |
| `darkenn:onboarding:v1` | `onboarding.js` | First Light completion |
| `darkenn:sound:v1` | `sound.js` | Sound preference |
| `darkenn:daily:v1:<date>:<grid>:<difficulty>` | `dailyResult.js` | Local Daily completion and best result |

`darkenn_player_id` belongs to obsolete dormant scaffolding and is not part of the new identity plan.

## Branch and PR status

- `main` at Sprint 0 creation: `069e04a`
- Daily release baseline source: `feature/sprint-4-daily-completion` at `71da473`
- Release branch: `feature/daily-leaderboard-release-v2`
- Existing draft stack:
  - PR #27: Daily mode foundation
  - PR #29: mode-toggle UI
  - PR #30: Daily fairness state machine

PRs #27, #29, and #30 remain draft and unmerged. Once the release branch is verified to contain their
work and the final integration PR is established, they may be closed as superseded. They must not be
merged independently.

## Verification model

The shipped app has no npm build command and no configured test runner. Current checks are:

```bash
node --check src/main.js
node --check src/ui.js
node --check src/dailyPuzzleGenerator.js
node --check src/dailyResult.js
node --check src/timer.js
git diff --check
```

Browser verification remains mandatory. Future sprints may add zero-dependency `node:test` files
without introducing a production build step.
