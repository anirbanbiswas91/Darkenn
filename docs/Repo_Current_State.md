# Repo Current State

> The source of truth for what exists in the checked-out code. Product intentions belong in the
> design documents; unfinished work belongs in Tickets.md.

_Last verified: 2026-06-10 on `sprint/daily-04-google-auth`._

## Release status

Darkenn has two distinct states that must not be confused:

- **Production `main`** is the shipped Casual game. It does not expose Daily Challenge or a real
  Global Leaderboard.
- **`sprint/daily-12-production-release`** is the current release-candidate branch. It contains the
  unreleased Daily client, Google/Twitch profile gate, server-owned attempts, validated score
  submission, the simplified Global Leaderboard, and the temporary Cloudflare QA origin.

The release candidate must not be merged to production until the temporary Cloudflare QA URL passes
Google, Twitch, Daily attempt, score submission, and public leaderboard verification.

## Stack and deployment

- Frontend: vanilla HTML, CSS, and native ES modules.
- No framework, bundler, npm dependency tree, or build command.
- Auth uses one reviewed exception: an exact-version Supabase JavaScript v2 browser ESM import that
  loads dynamically only when public configuration is present.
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
- The ritual menu contains About Darkenn, First Light Tutorial, and account controls; donation links have been removed.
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

- The Daily board is covered before Google sign-in and Start Challenge.
- Signed-out Daily shows `Continue with Google`; authentication alone never reveals the board.
- Start Challenge persists reveal consumption before exposing the board, then starts the timer.
- The board cannot be clicked while Daily is idle.
- The first durable reveal for one exact Daily identity is locally official.
- Later reveals, including after refresh, are explicitly practice-only.
- Unavailable, unreadable, or unwritable storage fails closed into practice mode.

This remains a client-side fairness layer. Google sign-in is now the client identity boundary, but
authoritative server-side attempt commitment has not been implemented.

### Deterministic puzzle generation

`src/dailyPuzzleGenerator.js` creates the same puzzle for the same identity:

```text
puzzle_key + grid_size + difficulty + generator_version
```

Canonical identity:

```text
daily|YYYY-MM-DD|grid|difficulty|daily-v1
```

The frozen `daily-v1` seed input remains:

```text
darkenn-daily-v1:${puzzleKey}:${gridSize}:${difficulty}
```

Current generator version:

```text
daily-v1
```

The module exports the canonical serializer, legacy-compatible seed serializer, unsigned 32-bit
`djb2` hash, and exact `mulberry32` PRNG. It applies deterministic unique source moves to an all-off
board and produces a solvable puzzle. Casual generation remains random.

Each result also includes a diagnostic hash of the row-major binary board:

```text
djb2-<eight lowercase hexadecimal digits>
```

This hash detects client/server drift; it is not cryptographic and must never be trusted as score
proof. Eight authoritative fixture identities live in `tests/fixtures/daily-v1.json`, with exact
boards, ordered source moves, and puzzle hashes. The porting requirements are frozen in
`docs/Daily_Generator_Server_Port_Contract.md`.

### Millisecond timer

`src/timer.js` now uses `performance.now()` internally.

- Casual still starts on the first tile press and displays `mm:ss`.
- Daily starts on reveal.
- Duplicate starts do not create duplicate intervals.
- Stop samples the exact elapsed duration once and freezes it.
- Reset returns elapsed time to zero.
- `getMs()` supplies the completion time independently of render tick cadence.
- Daily win details can use `formatTimeMs()` such as `42.37s`.

The browser measurement is precise client timing, not server proof.

### Completion validation and transport

`src/dailyCompletion.js` owns:

- move-index validation
- immutable Daily move recording
- local completion assembly
- internal consistency validation
- official submission readiness
- canonical snake_case DTO serialization

Daily moves derive from `moveSequence.length`, and every index is validated before board mutation.
Solve and forfeit sample the timer before visual transitions. Practice runs can still persist local
results but never produce a submission candidate.

The exact transport boundary is documented in `docs/Daily_Completion_Transport_Contract.md`. The DTO
contains only identity, ordered moves, elapsed milliseconds, and a server-issued attempt ID.
It excludes client score, rank, minimum moves, solved state, eligibility, hint state, and solver state.
Sprint 8 wires eligible solved Daily attempts to `submit-daily-score` through
`src/dailyScoreSubmissionService.js`. Casual, tutorial, practice, forfeited, assisted, and ineligible
runs stay local-only.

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

This object remains the local audit/completion record. If the solve is official and eligible,
`createDailySubmissionCandidate()` derives the smaller canonical network DTO and `main.js` submits
that DTO to the validator Edge Function.

### Local Daily results

`src/dailyResult.js` stores one schema-v2 record per complete Daily identity:

```text
darkenn:daily:v2:${puzzleKey}:${gridSize}:${difficulty}:${generatorVersion}
```

Stored records track:

- schema version and full Daily identity
- official reveal consumption and first reveal time
- latest attempt status
- completed status
- attempt count
- best clean moves
- best clean time in milliseconds
- completion timestamp

Existing `darkenn:daily:v1` completion records migrate on read. A migrated completion is treated as
having already consumed its official reveal. Corrupt records also fail closed instead of granting a
fresh eligible attempt. Local Daily records remain separate from Casual personal statistics.

### Google and Twitch account session plus player profile

`src/authConfig.js`, `src/authIntent.js`, `src/authSession.js`, `src/googleIdentity.js`, and
`src/playerProfile.js` own the new auth/profile boundary:

- exact pinned browser import: `@supabase/supabase-js@2.108.1`
- Google Identity Services ID-token exchange for the official rendered Google button
- Twitch OAuth redirect handling through Supabase
- automatic URL session detection, refresh, and persisted session handling through the official client
- stable private identity from `auth.users.id`
- signed-out Daily reveal gate
- profile-required Daily reveal gate until `players.nickname` exists
- safe session sign-out outside a running Daily
- ritual-menu account controls without displaying email
- callback URL cleanup
- internal return-path allowlist
- unsupported providers, anonymous sessions, and email-only identities are not official Daily identities

Before redirect, `sessionStorage` contains only mode, grid size, difficulty, and an allowlisted return
path. It never contains board state, move sequence, reveal state, eligibility, or an attempt ID.
After a successful callback the bracket is restored, the Daily board remains hidden, and the player
must choose a leaderboard name if needed, then separately press Start Challenge.

The committed Supabase publishable key and Google Web Client ID are public browser configuration.
Provider secrets and Supabase secret/service-role keys remain outside the repository. Setup is
documented in `docs/Google_OAuth_Setup.md`.

## Global Leaderboard state

Sprint 9 replaced the left-pane placeholder with public Global Leaderboard browsing. The MVP UI now
uses a standalone `leaderboard.html` page instead of a modal.

- `index.html` contains a real `#leaderboard-trigger` button link to `leaderboard.html`, beneath
  the `Hall of Calm` preview.
- The left-pane card shows a compact top-five all-time preview with rank, player, and score.
- `leaderboard.html` renders one Global Leaderboard table with no visible date/grid/difficulty
  filters.
- `src/leaderboardService.js` reads only the safe `public.daily_leaderboard` view.
- Public reads do not require sign-in.
- Rows show rank, leaderboard name, date, grid, difficulty, moves, precise time, and score.
- Country display is intentionally deferred; the current browser/Supabase flow has no trustworthy
  country source, so any future country column needs a dedicated privacy-aware data-source sprint.
- MVP sorting is score descending, then moves ascending, then time ascending, then accepted timestamp.
- Official Daily score submission remains wired through `submit-daily-score` after an eligible Daily solve.
- Sprint 4a adds the `players` profile migration.
- Sprint 5 adds the local competition schema migration for `daily_attempts`, `daily_scores`,
  private audit storage, and the safe `daily_leaderboard` read view.
- Sprint 6 adds the local `start-daily-attempt` Edge Function and client service.
- Official Daily reveal now waits for a server attempt response before the board is shown.
- Sprint 7 adds the `submit-daily-score` Edge Function and validation helper migration on the
  release branch. The function reconstructs `daily-v1`, replays submitted moves, computes minimum
  moves and display score server-side, writes private audit diagnostics, and returns rank using the
  same ordering as the public leaderboard view.
- Sprint 8 adds the browser submission bridge. A solved official Daily result auto-submits after the
  win flow starts, displays accepted/already-accepted/retry/rejected states in the win modal, and
  preserves local completion data if the network fails.
- Sprint 9 adds signed-out-safe public leaderboard browsing from the left pane. The current MVP
  presentation opens the dedicated `leaderboard.html` rankings page.
- Sprint 10 adds no-spoiler Daily result sharing and safe bracket deep links. Daily links select the
  requested Daily bracket with the board still hidden; they never authenticate, create a profile,
  commit an attempt, reveal the board, or start the timer.
- Sprint 11 adds release hardening checks, request-size guards on Daily Edge Functions, log hygiene,
  `supabase/migrations/202606120002_harden_daily_release_schema.sql`, and
  `docs/Production_Release_Runbook.md` for security, provider, concurrency, rollback, and anti-cheat
  verification before the final combined release.

Public leaderboard reads are available signed out. Official Daily participation still requires Google
or Twitch sign-in plus a server-owned leaderboard name before revealing an official Daily board.

Past Daily deep links are treated as ended historical brackets. They can be inspected, but they do not
open the official attempt path.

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

The replacement architecture uses or will use:

- Google/Twitch OAuth through the dedicated new Supabase Auth modules
- `players`, `daily_attempts`, and `daily_scores`
- millisecond `time_ms`
- Daily identity including generator version
- Edge Functions for attempt commitment and score validation
- direct client writes denied by RLS
- first official attempt only for global ranking; practice replays remain local/personal history only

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
lastDailyCompletion, dailyPracticeOnly, dailyAttemptId,
dailyStartPending, dailySubmissionCandidate, dailySubmissionStatus,
dailySubmissionResult, dailySubmissionError, dailySubmissionOwnerId,
dailyCompletionErrors,
authStatus, authUserId, authProviders, authActiveProvider, authError,
profileStatus, profileNickname, profileError
```

## Active localStorage keys

| Key | Owner | Meaning |
|---|---|---|
| `darkenn_best_moves` | `storage.js` | Casual best moves by bracket |
| `darkenn_best_times` | `storage.js` | Casual best seconds by bracket |
| `darkenn_total_solved` | `storage.js` | Casual lifetime solved count |
| `darkenn:onboarding:v1` | `onboarding.js` | First Light completion |
| `darkenn:sound:v1` | `sound.js` | Sound preference |
| `darkenn:auth:v1` | Supabase Auth client | Signed-in browser session after configuration |
| `darkenn:daily:v2:<date>:<grid>:<difficulty>:<generator>` | `dailyResult.js` | Reveal consumption, attempt state, and local Daily best |
| `darkenn:daily:v1:<date>:<grid>:<difficulty>` | `dailyResult.js` | Legacy result read only for safe migration |

`darkenn_player_id` belongs to obsolete dormant scaffolding and is not part of the new identity plan.
`darkenn:auth-intent:v1` is short-lived `sessionStorage`, not localStorage.

## Branch and PR status

- `main` at Sprint 0 creation: `069e04a`
- Daily release baseline source: `feature/sprint-4-daily-completion` at `71da473`
- Release candidate branch: `sprint/daily-12-production-release`
- Temporary QA deployment: Cloudflare Pages project configured from the release-candidate branch
  with its origin allowlisted in `src/authConfig.js`, Supabase Auth, and Google OAuth.
- Existing draft stack:
  - PR #27: Daily mode foundation
  - PR #29: mode-toggle UI
  - PR #30: Daily fairness state machine
  - PR #35: persisted reveal state
  - PR #36: deterministic generator contract
  - PR #37: timer and completion contract

PRs #27, #29, and #30 remain draft and unmerged. Once the release branch is verified to contain their
work and the final integration PR is established, they may be closed as superseded. They must not be
merged independently.

## Verification model

The shipped app has no npm build command or npm test script. Focused modules use Node's built-in
test runner. Current checks are:

```bash
node --check src/main.js
node --check src/ui.js
node --check src/dailyPuzzleGenerator.js
node --check src/dailyResult.js
node --check src/timer.js
node --check src/authConfig.js
node --check src/authIntent.js
node --check src/authSession.js
node --check src/share.js
node --test tests/dailyPersistence.test.mjs
node --test tests/dailyGenerator.test.mjs
node --test tests/timer.test.mjs tests/dailyCompletion.test.mjs
node --test tests/authIntent.test.mjs tests/authSession.test.mjs
node --test tests/*.test.mjs
git diff --check
```

Browser verification remains mandatory. Focused Daily modules use built-in `node:test` without
introducing a production build step.
