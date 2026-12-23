# Repo Current State

> The source of truth for what exists in the checked-out code. Product intentions belong in the
> design documents; unfinished work belongs in Tickets.md.

_Reviewed 2026-12-07 on `feature/fold-the-night-prototype`. Half Light updated 2026-12-14._

## Release status

The feature branch contains both 300-stage Casual campaigns and one Daily standings bracket per style,
grid, and UTC date. On 13 December 2026 [Phase 4](../tasks/phase-4-backend.md) installed the nine
December migrations and `daily-ranked` v1 in the existing Supabase project. V3 has no schedule or
release state. The public site still uses the previous service. The [launch plan](../tasks/production-launch-readiness.md)
tracks remaining review, hosted testing, private import, reset and frontend deployment.

## Stack and deployment

- Frontend: vanilla HTML, CSS, and native ES modules.
- No framework, bundler, npm dependency tree, or build command.
- Auth uses one reviewed exception: an exact-version Supabase JavaScript v2 browser ESM import that
  loads dynamically only when public configuration is present.
- Run locally with:

  ```bash
  python -m http.server 8000 --bind 127.0.0.1
  ```

- Wrangler serves the repository root with a default-deny `.assetsignore` list. Keep its explicit
  paths aligned with the three HTML entry points and their dependencies. Run
  `node --test tests/releaseAssets.test.mjs` after changing browser assets.
- A push to `main` can deploy production, so feature branches must not be pushed or merged directly
  into `main`.

## Liquid Light in the game

On this branch, accepted taps play the 450 ms Luminous Wave in Casual, Daily Challenge and Daily
Practice for both styles. Every layout uses Directional Flow with Shared Edge Glow. One line per
affected neighbor fades in over the bulbs starting 31.5 ms after the tap. Light travels toward
a neighbor that gains lit bulbs and away from one that loses them. If the count stays the same,
the line shimmers in place. Each shared edge glows briefly. Folded stacks retain their radial
change at the tap and curved waves in neighboring layers.
Playing boards use 8% stronger highlights and shadows to give the bulbs more depth.
First Light retains its original styling and animation.

The board, tap count and timer update independently of the animation. A winning tap finishes its
450 ms drain before the ink bloom starts. Ranked wins also wait for confirmation. A winning
unfold waits for the flap to settle. One backdrop expands behind the result, using a pre-rendered
watercolor texture on desktop and a gradient on mobile. The dialog enters 280 ms into the bloom.
Reduced motion shows the settled backdrop and result immediately. See the
[game checks](Manual_Verification_Guide.md#luminous-wave-in-the-game).

## Liquid Light preview

`prototypes/liquid-light/` remains a local comparison using public Casual puzzles. Open
`?study=final` for the [selected animation](Manual_Verification_Guide.md#luminous-wave-reference)
or `?study=folded` for the [folded alternatives](Manual_Verification_Guide.md#folded-light-comparison).
The preview never opens an account, reads a Daily schedule, records scores or changes saved progress.
The root `.assetsignore` excludes it and its playback controls from deployment.

## Ranked Daily Challenge

- **Play** chooses Casual or Daily Challenge, and **Puzzle style** chooses Full Light or Half Light.
  The two controls sit above the board, side by side on desktop and stacked on phones. The default is
  Casual · Full Light. Casual retains the in-progress board for each style while the page stays open.
- Daily uses inverted scenery on a slate and teal background, including on the start screen. The
  Stats card uses light text on slate, and the board, control boxes, and lotus keep their original
  colors. Both switch groups have accessible names.
- `Hall of Calm` standings preview and the `Global Leaderboard` link appear below the left `Puzzle` card in Casual (`Full Light` and `Half Light`) as well as in Daily Challenge (hidden only during First Light onboarding), alongside a direct `Global Leaderboard` link inside the Darkenn menu. Stats, Puzzle, and both leaderboard icons use circular line art alongside the Controls icon, matched by an inline SVG `#sound-toggle` pill in the top-right corner tools.
- Loopback preview unlocks both Casual campaigns. Only the exact HTTPS origins darkenn.com
  and www.darkenn.com initialize live Supabase. Local and hosted previews use offline Practice
  when the Daily service is unavailable. Real ranked QA requires an isolated test configuration.
- Each UTC date has four Full Light grids and five Half Light grids. Players choose only the size.
  Full Light uses the V3 chase gates and cycles its 32 eligible 4×4 boards. Half Light tests fixed-layout
  chasing with exact pars of 5, 5, 6, and 7 taps on the larger grids. Its 4×4 schedule includes the
  Saturday double-fold requirement. Casual progression does not gate Daily grids.
- The schedule author certifies par and separates ranked, Practice, and public campaign patterns.
  The Full Light 4×4 rotation can reuse ranked patterns across cycles. Scheduled boards and alternate
  Practice boards live in private storage. The original Daily can be replayed after its UTC close.
- When the server cannot be reached, undated Daily Practice uses a public campaign board at the selected size.
- `daily-ranked` supplies the server date, schedule, available sizes, and the selected grid’s attempt
  status without revealing the board. After sign-in and profile setup, each style permits one ranked
  attempt per account, grid, and UTC date. In the lobby, players can select any scheduled grid.
  Resume restores that grid’s board, fold axes, taps, and running clock. The same tab also remembers
  which sides moved when session storage is available. A pending Start or Forfeit locks the selectors.
  Either switch prompts for confirmation when it would leave a running ranked attempt.
- The server accepts numbered tap and fold actions in order and preserves the first submission of an
  action across identical retries. During reconnection the clock keeps running and the board waits for
  reconciliation. Folds add zero taps. Half Light is solved when dark and unfolded, and the result is
  recorded at the solving action before the win animation.
- Ranked date, style, and size travel in share links and sign-in intent. Undated lobbies
  follow the server day. A linked date stays selected while switching styles, and older Half Light
  links default to 4×4. See the [ranked Daily playtest](Manual_Verification_Guide.md#ranked-daily-challenge).

## Half Light campaign

Choose **Casual** and **Half Light** on the homepage. Open
`/?mode=fold` on the local static server. The former `/prototypes/fold-the-night/` preview redirects
to that entry point. Half Light uses the homepage board, controls, stats, and win modal.

- Half Light contains 300 ordered stages across 4×4 through 8×8. Each size has 60 stages in five pages
  of 12. A first clear opens the next stage, and 12 distinct clears open the next size. The 120 original
  boards keep their IDs. Authoring targets are exact at 4×4 and verified achievable at larger sizes.
- Casual and Daily share four **Dot folds** buttons in Left, Right, Top, Bottom order.
  Half Light uses Full Light’s title size, ornament and vertical spacing. The four buttons
  are evenly spaced across the middle 75% of the board, with at least 8px between buttons.
  Each 46px charcoal circle shows a 4×4 grid of dots. The gold half marks the edge to fold.
  On a fold, the gold dots move to the opposite half and a gold ring marks the active button.
  Select it again to unfold. The opposite button stays disabled until that edge opens.
  Hover or keyboard focus shows the current action in a charcoal tooltip with a gold light.
  Disabled controls explain the restriction on hover and through their accessible descriptions.
  Enabled controls highlight the matching board edge. Swipe right to fold Left, left to fold Right, down to fold Top or
  up to fold Bottom. Reverse the swipe to unfold.
- Across all 300 stages (including 4×4 stages 1–12), Left, Right, Top, and Bottom folds can be
  used and combined in either order. Taps flip every layer in the visible cross. Only taps
  count toward Moves. A dark board finishes when fully unfolded.
- A recessed matte hinge marks each available fold axis. It forms a narrow seam on even boards
  and spans the fixed center row or column on 5×5 and 7×7. The 200 ms fold pivots through the
  center of the hinge. With reduced motion enabled, the layout changes immediately.
- `foldView.js` maps visible stacks to the same engine indices from either side. Hints,
  screen-reader coordinates and golden light follow the displayed stacks. Ranked actions still
  use the original axes and tap indices, with unchanged timing and scoring. Casual and Daily
  wait quietly for the final unfold. Swipe outside the board to scroll and pinch to zoom.
- Both Casual modes show Moves, Timer, Best Moves, Best Time, and Total Solved. Half Light shows
  the player's own Best Moves for the active puzzle after a clear. The campaign timer starts on
  the first tap, pauses when switching modes, and freezes when using Hint. A hint-free clear can
  set a Best Time for the active puzzle.
- `darkenn:campaign:half-light:v1` stores stage completions, bests, and the active stage. The active
  board stays in memory during mode switches. If browser storage is unavailable, progress lasts for the tab.
- Loopback preview opens all 300 stages and saves clears (`Best Moves`, `Best Time`, and solved
  counts) locally so Stage Best populates while testing (`allowAnyStage: previewAll`). Add
  `preview=off` to the URL to check sequential chapter unlocks.
- Casual Half Light plays signed out and records campaign results locally.

See the [Half Light playtest](Manual_Verification_Guide.md#half-light) for the controls and
expected results.

## Casual Full Light

The original Lights Out rules are available as **Casual · Full Light**:

- Cell presses toggle the selected cell and its four orthogonal neighbours.
- Grid sizes 3×3 through 7×7 with 60 authored stages per size. The shared picker uses the same
  unlock milestones as Half Light with separate progress. Each chapter is ordered by exact par.
- GF(2) solver, minimum-move calculation, and hints.
- The shared game board draws the hint outline above adjacent tiles. The violet outline pulses
  three times and stays visible. With reduced motion the outline is static.
- Casual timer starts on the first valid tile press.
- Local best moves, best time, and total solved.
- First Light three-step onboarding uses the shared violet outline for the target tile and a
  softer sage cue on the tiles that will toggle alongside it. The guide tracks the three taps
  and previews the highlighted move with static Before and After boards. It keeps the last pair
  on completion. The guide sits beside the board on desktop and below it on phones. With motion
  enabled, the main board highlights Before and After in time with the preview. Game controls
  stay disabled throughout First Light. The completion board shows “You’re ready.” with
  Start Darkenn and Replay Tutorial. Replay restarts the lesson in place.
- Ritual menu with About Darkenn, First Light Tutorial, and account controls.
- Sound effects and persisted mute preference.
- Ink-bloom win transition and win modal.
- Casual result sharing.
- Keyboard, ARIA, mobile, and reduced-motion behavior.

## Legacy Daily Challenge

This section records the bracket-based Daily client and its compatibility paths. New ranked dates
use the server-owned flow above.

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

The early releases used this local fairness layer. The legacy `start-daily-attempt` function later
added authenticated attempt commitment for its bracket-based competition.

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

Legacy generator versions:

```text
daily-v1, daily-v2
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

## Daily sign-in and player profile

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

Before redirect, `sessionStorage` holds mode, an allowlisted return path, and either the selected
ranked style, UTC date, and optional Half Light size or a legacy grid and difficulty. It carries no
board or attempt state.
After a successful callback the selection is restored, the Daily board remains hidden, and the player
must choose a leaderboard name if needed, then separately press Start Challenge.

The committed Supabase publishable key and Google Web Client ID are public browser configuration.
Provider secrets and Supabase secret/service-role keys remain outside the repository. Setup is
documented in `docs/Google_OAuth_Setup.md`.

## Global Leaderboard state

- Hall of Calm shows the selected style’s top five scores (with grid size) across all UTC dates and grids, and links to the standalone Global Leaderboard where players switch between Full Light and Half Light without date or grid filtering.
- On loopback addresses, those two Daily ranking surfaces show labeled fictional players for a
  local demo. Set `preview=off` to disable sample rows. This cannot enable production access.
- The server ranks each style globally across all dates and grids by score descending, then elapsed milliseconds, taps, completion time, and stable attempt ID.
  Both styles score `base × (par ÷ taps) ÷ log₂(seconds + 2)` and round once. The result modal and
  public `daily_launch_leaderboard` projection use the same stored score. Account IDs, attempts,
  future boards, and actions remain private. The frontend has no Legacy archive.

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

Current clients use the dedicated Auth and profile modules and the ranked Daily service. The
ranked migration keeps challenge boards, attempt history, and result writes private. Legacy score
reads continue through the approved public view.

Do not paste credentials into the old files. Service-role credentials must never appear in browser
code.

## State shape

`createInitialState()` currently includes:

```text
gridSize, difficulty, board, initialBoard, moves, started, solved,
hintIndex, usedHint, timerSeconds, timerMs, generatedMoveCount,
solutionMoves, solutionMoveCount, initialSolutionMoveCount,
bestMoves, bestTimes, totalSolved,
gameMode, ruleset, foldGame, rankedDaily, dailyFoldGame, dailyInputPaused,
challengeStarted, challengeStartedAt, usedSolver,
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
| `darkenn:campaign:full-light:v1` | `casualCampaign.js` | Full Light stage clears, best moves, hint-free best milliseconds, and active stage |
| `darkenn:campaign:half-light:v1` | `casualCampaign.js` | Half Light stage clears, best moves, hint-free best milliseconds, and active stage |
| `darkenn:onboarding:v1` | `onboarding.js` | First Light completion |
| `darkenn:sound:v1` | `sound.js` | Sound preference |
| `darkenn:auth:v1` | Supabase Auth client | Signed-in browser session after configuration |
| `darkenn:daily:v2:<date>:<grid>:<difficulty>:<generator>` | `dailyResult.js` | Legacy reveal consumption and local Daily best |
| `darkenn:daily:v1:<date>:<grid>:<difficulty>` | `dailyResult.js` | Legacy result read only for safe migration |

`darkenn_player_id` belongs to obsolete dormant scaffolding and is not part of the new identity plan.
The launch campaigns begin at zero and ignore the previous Casual bracket stats and Half Light chapter saves.
`darkenn:auth-intent:v2` stores the short-lived style, date, and grid in `sessionStorage`.
`darkenn:daily-fold-sides:<grid>:v1` optionally remembers ranked Half Light side choices in
`sessionStorage` for the matching date and grid. The server remains authoritative for the attempt.
Ranked attempts resume from the server rather than an eligibility flag in localStorage.

## Historical Daily release baseline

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

The covered Daily lobby displays the lotus artwork and `#daily-size-picker` cleanly inside `.daily-overlay` (highlighting the active grid button in deep sage green with a golden border/glow, paired with a nocturnal slate `#19232c` footer band). Today's lobby offers ranked play, and historical links retain Replay Board.

## Product Polish Sprint Updates (`feature/product-polish-sprint`)

- **Cache policy & asset footprint:** Root `_headers` serves HTML with `max-age=0, must-revalidate` and versioned CSS/JS with long immutable caching; `tests/releaseAssets.test.mjs` and `tests/releaseCacheParity.test.mjs` verify `.assetsignore`, `_headers`, and `?v=` parity across all HTML entrypoints and published modules. Removed obsolete `sound-icon.png`, duplicate `mist-bottom-left-o.webp`, `stats-heading-icon.png`, `src/confetti.js`, and `src/storage.js`; replaced `auth-callback.html` styles and ring image with lightweight self-contained markup (`< 3 KB`); and resized scenic WebPs to `2×` desktop scale (`~451 KB` total art).
- **Performance & resilience:** `src/solver.js` caches per-size toggle matrices and computes hints lazily on Hint click; `renderTimer()` updates only the timer node on 1s ticks; `renderFoldPicker()` memoizes stage button state; sessionless Casual loads defer importing Supabase Auth until Daily Challenge is opened; and `main.js` syncs mute state and campaign progress across tabs via `storage` events while preserving chosen Daily grid/date selections across Casual switches.
- **Accessibility & layout polish:** Non-grid UI targets meet `>= 44×44px` hit areas across mobile and tablet breakpoints; Full Light and Half Light share steady board-frame dimensions on desktop laptops; First Light displays its step checklist & Before/After comparison cleanly above the tutorial board on phones; and `leaderboard.html` right-aligns numeric columns inside borderless `.score-cell` highlights.
- **Post-sprint feedback fixes (`fix/polish-feedback`):** Removed the visible Half Light stage subtitle (`#campaign-stage-title`) from the Puzzle card, restored the circular `.card-icon.controls-icon` heading mark on the `Controls` card, restored `--side-panel-offset: clamp(60px, 5.6vw, 80px)` (with `--app-bottom-space: clamp(10px, 1.4vw, 20px)`) so both desktop side panels align vertically with `main`, rounded fractional `performance.now()` clear times cleanly to integer milliseconds in `stopTimerForStats()` and `recordCampaignClear()`, and enabled local preview-unlocked stage solves to record `Best Moves`, `Best Time`, and `Total Solved` (`allowAnyStage`).
