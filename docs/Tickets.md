# Tickets

> Work status for Half Light and the combined Daily Challenge and Global Leaderboard release.

_Last reviewed: 2026-06-10 on `sprint/daily-04-google-auth`._

## Delivery rules

- Daily Challenge and the Global Leaderboard ship together through one final merge to `main`.
- Sprint branches target `feature/daily-leaderboard-release-v2`.
- The release branch's PR to `main` remains draft until every release gate passes.
- Existing PRs #27, #29, and #30 remain draft and unmerged until they are closed as superseded.
- No ticket may revive the old generic `scores`/`time_secs` client submission design.
- There is no `npm run build`.

Status keys:

```text
TODO | IN PROGRESS | IN REVIEW | DONE | BLOCKED
```

---

## Liquid Light integration — IN REVIEW

The selected [Luminous Wave](Manual_Verification_Guide.md#luminous-wave-reference) is wired into
Casual, ranked Daily and Practice for both styles. First Light keeps its own animation. Use the
[game checks](Manual_Verification_Guide.md#luminous-wave-in-the-game) to review rapid taps, folds,
the win sequence, ranked reconciliation in staging and performance on physical phones.

# Half Light

### F1 - Homepage chapter - IN REVIEW

**Branch:** `feature/fold-the-night-prototype`

- The first-party homepage mode and the 120-puzzle chapter are available for local review. Open
  `/?mode=fold` on the static server.
- The focused Fold tests cover all 120 targets, double folds, ordered unlocks, replay, hints, and
  saved progress.
- Complete the [Half Light and cross-mode browser checks](Manual_Verification_Guide.md#half-light)
  on the approved preview before owner review and a production merge.

# Ranked Daily size brackets

### Half Light ranked grid choice - IN REVIEW

- Nine private Daily brackets per UTC date and one ranked attempt per account, style, and grid.
- Verify the private schedule, authentication, resume, and ranking in approved staging
  before the production cutover. See the [ranked Daily checklist](Manual_Verification_Guide.md#ranked-daily-challenge).

# Completed Daily client baseline

These tickets are complete on the release branch but are not live on production `main`.

### D0 - Daily mode foundation - DONE

**Branches:** `feature/sprint-1-daily-mode-foundation`, PR #27

- Add Casual and Daily modes.
- Add hidden Daily pre-start overlay.
- Add Start Challenge.
- Block Daily hints.
- Keep Daily controls hidden during First Light.

### D1 - Refined mode selector - DONE

**Branch:** `feature/sprint-1a-daily-mode-toggle-ui`, PR #29

- Add the segmented lotus Casual/Daily control.
- Preserve Casual as default.
- Add Daily action presentation.

### D2 - Daily fairness state machine - DONE

**Branch:** `feature/sprint-1b-daily-fairness-state-machine`, PR #30

- Add idle, running, solved, and forfeited states.
- Add Daily setup floor: 4x4 Medium.
- Add setup locks and forfeit confirmation.
- Capture move sequence.
- Add session-level first-reveal protection.

Known limitation: session protection is not persisted and can be lost on refresh.

### D3 - Deterministic Daily generation - DONE

**Branch:** `feature/sprint-2-deterministic-puzzle`

- Add `daily-v1`.
- Generate by UTC date, grid, and difficulty.
- Use dependency-free seeded generation.
- Keep Casual random.

### D4 - Millisecond timer - DONE

**Branch:** `feature/sprint-3-ms-timer`

- Use `performance.now()`.
- Start Daily timing on reveal.
- Preserve first-click Casual timing.
- Add millisecond result formatting.

### D5 - Completion payload and local result - DONE

**Branch:** `feature/sprint-4-daily-completion`

- Build the local Daily completion payload.
- Store move sequence and `timeMs`.
- Persist completion and best clean local result.
- Display completed-today state.

No network submission exists.

### D6 - Consolidate release baseline - IN REVIEW

**Branch:** `feature/daily-leaderboard-release-v2`

- Consolidate D0 through D5 without rewriting history.
- Update the repository documentation.
- Keep all backend and OAuth behavior disconnected.
- Open one draft integration PR to `main`.

**Verify:** Manual Verification Guide, Sprint 0 baseline.

---

# Remaining release sprints

### R1 - Persist official reveal and practice state - IN REVIEW

**Branch:** `sprint/daily-01-persistence`

- Persist reveal consumption before board visibility.
- Refresh never restores official eligibility.
- Persistence failure fails closed.
- Migrate existing local Daily results safely.
- Clearly label later attempts as practice.
- Add zero-dependency persistence tests.

**Verification:** `node --test tests/dailyPersistence.test.mjs`

### R2 - Freeze deterministic generator contract - IN REVIEW

**Branch:** `sprint/daily-02-generator-contract`

- Add canonical identity serialization.
- Add stable diagnostic puzzle hash.
- Add daily-v1 fixtures.
- Add zero-dependency deterministic and solvability tests.
- Document exact client/server bitwise behavior.

**Verification:** `node --test tests/dailyGenerator.test.mjs`

### R3 - Harden timer and completion transport - IN REVIEW

**Branch:** `sprint/daily-03-completion-contract`

- Make elapsed milliseconds and timing boundaries explicit.
- Validate move indexes and move count.
- Add canonical snake_case submission DTO.
- Exclude client score, rank, solved state, and minimum moves from authoritative input.

**Verification:** `node --test tests/timer.test.mjs tests/dailyCompletion.test.mjs`

### R4 - Add Google OAuth - COMPLETE

**Branch:** `sprint/daily-04-google-auth`

- Keep Casual and leaderboard reads signed-out.
- Require Google sign-in before Daily reveal.
- Restore bracket intent after OAuth without starting an attempt.
- Add safe session and sign-out handling.
- Keep Google email private.

**Verification:** `node --test tests/authIntent.test.mjs tests/authSession.test.mjs`

### R4a - Add Twitch Auth and player profile - IN REVIEW

**Branch:** `sprint/daily-04a-multi-provider-profile`

- Keep Google and add Twitch as the two MVP official identity providers.
- Exclude Discord, Email/password, anonymous, guest, and nickname-only Daily paths.
- Use the official Google Identity Services rendered button and Supabase ID-token exchange.
- Preserve Twitch redirect intent without revealing the board.
- Add `players` profile with 4-15 character alphanumeric nickname.
- Enforce case-insensitive nickname uniqueness with RLS.
- Require profile completion before Start Challenge.
- Keep provider email/profile names private.

**Verification:** `node --test tests/authIntent.test.mjs tests/authSession.test.mjs tests/playerProfile.test.mjs`

### R5 - Add Supabase schema and RLS - IN REVIEW

**Branch:** `sprint/daily-05-supabase-schema`

- Add `daily_attempts`, `daily_scores`, and private audit storage.
- Preserve the `players` table from Sprint 4a.
- Add official-bracket constraints, first-attempt uniqueness, and ranking indexes.
- Allow safe public leaderboard reads.
- Deny direct client writes.
- Keep service credentials server-only.

**Verification:** `node --test tests/dailyCompetitionSchema.test.mjs`

### R6 - Commit official attempt before reveal - IN REVIEW

**Branch:** `sprint/daily-06-attempt-service`

- Add `start-daily-attempt` Edge Function.
- Atomically allow one official attempt per signed-in Google/Twitch user and bracket.
- Return practice-only for later attempts.
- Reveal only after successful server commitment.
- Handle concurrent tabs and network failure safely.

**Verification:** `node --test tests/dailyAttemptService.test.mjs tests/startDailyAttemptFunction.test.mjs`

### R7 - Validate and store Daily score - COMPLETE ON RELEASE BRANCH

**Branch:** `sprint/daily-07-score-validator`

- Reconstruct `daily-v1` server-side.
- Replay and verify the move sequence.
- Compute moves, minimum moves, and score server-side.
- Enforce time sanity checks.
- Accept only the first official attempt result; exact retries are idempotent and practice replays never improve global rank.
- Return official rank.
- Add the `submit-daily-score` Edge Function and score-validation helper migration.
- Keep browser authority limited to move sequence, time, and the server-issued attempt id.

**Verification:** `node --test tests/submitDailyScoreFunction.test.mjs`

### R8 - Add official Daily submission flow - COMPLETE ON RELEASE BRANCH

**Branch:** `sprint/daily-08-submit-flow`

- Show submission only after an eligible official Daily solve.
- Use the already confirmed server-owned leaderboard name.
- Submit only to the validation Edge Function.
- Add loading, success, error, and retry states.
- Never submit Casual or practice runs.
- Preserve local completion if the network fails.
- Prevent a different signed-in identity from retrying an old solved attempt.

**Verification:** `node --test tests/dailyScoreSubmissionService.test.mjs tests/dailySubmitFlow.test.mjs`

### R9 - Add clickable Global Leaderboard - COMPLETE ON RELEASE BRANCH

**Branch:** `sprint/daily-09-leaderboard-ui`

- Turn the left-pane Global Leaderboard area into a `Hall of Calm` preview with a real button link.
- Show a compact top-five all-time preview with rank, player, and score.
- Open a dedicated `leaderboard.html` rankings page.
- Allow signed-out reads.
- Use one MVP table with no visible date/grid/difficulty filters.
- Show loading, empty, loaded, and error states without a Retry button.
- Rank by official score, then moves, milliseconds, and creation time.
- Show rank, player, date, grid, difficulty, moves, time, and highlighted score.
- Keep private identity fields out of the browser query and UI.

**Verification:** `node --test tests/leaderboardService.test.mjs tests/leaderboardUi.test.mjs`

### R10 - Add Daily sharing and safe deep links - COMPLETE ON RELEASE BRANCH

**Branch:** `sprint/daily-10-share-deep-link`

- Preserve Casual sharing.
- Add spoiler-free Daily result text.
- Open the selected Daily bracket without revealing or consuming an attempt.
- Validate malformed, past-date, and unsupported-version links.
- Keep historical links out of the official attempt path.

**Verification:** `node --test tests/share.test.mjs`

### R11 - Production hardening - COMPLETE ON RELEASE BRANCH

**Branch:** `sprint/daily-11-hardening`

- Test OAuth, RLS, CORS, rate limiting, concurrency, tampering, and privacy.
- Test all Daily lifecycle and refresh paths.
- Run full Casual, onboarding, sound, mobile, keyboard, and reduced-motion regression.
- Add production and rollback runbooks.
- Add executable hardening checks for client secret exposure, metadata authorization, RLS/direct-write
  posture, public leaderboard fields, nickname format, request-size bounds, log hygiene, and obsolete
  scaffold isolation.
- Add a schema hardening migration for the Supabase advisor findings: security-invoker leaderboard
  view, safe column-level public score reads, optimized player RLS policies, and a composite Daily
  score foreign-key index.

**Verification:** `node --test tests/releaseHardening.test.mjs`

### R12 - Final combined production release - RELEASE CANDIDATE

**Branch:** `sprint/daily-12-production-release`

- Deploy and test a temporary Cloudflare Pages QA URL before client release.
- Integrate the latest `main` into the release candidate without rewriting the Sprint stack.
- Verify production OAuth, Supabase redirects, Google origins, and Twitch callback behavior on QA.
- Verify the public leaderboard page remains wired and signed-out readable.
- Close PRs #27, #29, and #30 as superseded.
- Mark the one release PR ready only after QA passes.
- Repository owner merges `feature/daily-leaderboard-release-v2` to `main`.

---

# Deferred cleanup

### H1 - Remove obsolete leaderboard scaffolding - TODO

Delete or permanently quarantine `src/supabase.js` and `src/scoreSubmission.js` after the replacement
API modules are verified. Do not extend them.

### H2 - Confirm unused confetti module - TODO

Confirm `src/confetti.js` is unused and remove it or document why it remains.

### H3 - Expand zero-dependency tests - TODO

Use `node:test` for pure modules without introducing a production dependency or build process.
