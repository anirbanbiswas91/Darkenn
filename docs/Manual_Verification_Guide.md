# Manual Verification Guide

Darkenn has no npm build command. Browser verification is required.

## Setup

```bash
cd darkenn-daily-sprint-4
python -m http.server 8000 --bind 127.0.0.1
```

Open:

```text
http://127.0.0.1:8000/
```

Always check:

- Browser console has no errors.
- With the publishable-key placeholder, no Supabase request occurs and auth fails closed.
- With auth configured, requests go only to the pinned ESM host and the configured Supabase Auth
  origin.
- Desktop and 390px mobile layouts have no horizontal overflow.
- Keyboard focus and Enter/Space activation work.
- Reduced motion remains usable.

Useful local reset:

```js
localStorage.removeItem("darkenn:onboarding:v1");
location.reload();
```

---

## Ritual menu donation-link removal

- Open the Darkenn menu on desktop and mobile.
- Confirm it contains About Darkenn, First Light Tutorial, and account controls, with no Support Darkenn entry or donation link.
- Use Tab to navigate the remaining controls and verify About Darkenn and First Light Tutorial still open.
- Confirm closing the menu with Escape still works.

# Sprint 0 release baseline

## Git ancestry

Before the documentation commit:

```bash
git rev-list --count origin/main..HEAD
git rev-list --count HEAD..origin/main
git merge-base origin/main HEAD
git log --oneline origin/main..HEAD
```

Expected:

- 12 commits ahead.
- 0 commits behind.
- Merge base `069e04a`.
- Daily foundation through Sprint 4 appears once.

After the documentation commit, the release branch is 13 commits ahead. The first 12 commits must
remain unchanged.

## Static checks

```bash
node --check src/main.js
node --check src/ui.js
node --check src/dailyPuzzleGenerator.js
node --check src/dailyResult.js
node --check src/timer.js
node --check src/authConfig.js
node --check src/authIntent.js
node --check src/authSession.js
node --test tests/dailyPersistence.test.mjs
node --test tests/dailyGenerator.test.mjs
node --test tests/timer.test.mjs tests/dailyCompletion.test.mjs
node --test tests/authIntent.test.mjs tests/authSession.test.mjs
git diff --check
```

## First Light

1. Remove `darkenn:onboarding:v1` and reload.
2. Confirm no live board, Daily overlay, or mode selector appears behind the tutorial.
3. Complete center, top-right, bottom-left.
4. Confirm Start Darkenn reveals a fresh Casual puzzle.
5. Confirm the tutorial does not produce a Daily completion.

## Casual regression

1. Confirm Casual is selected by default.
2. Press a corner, edge, and centre cell and verify orthogonal toggles.
3. Confirm timer starts on the first valid press.
4. Use Hint and confirm the indicated cell remains clickable.
5. Reset and New Puzzle reset moves and timer correctly.
6. Change every grid size and difficulty.
7. Solve a puzzle and verify:
   - ink transition
   - win modal
   - local stats
   - Share action
8. Confirm sound and ritual menu behavior.

## Daily mode and setup floor

1. Select Daily from 3x3 Easy.
2. Confirm the setup moves to 4x4 Medium.
3. Confirm 3x3 and 4x4 Easy are unavailable in Daily.
4. Confirm the Daily overlay covers the board.
5. Confirm board cells cannot be pressed before Start Challenge.
6. Confirm Hint is unavailable.

## Daily reveal and timer

1. Sign in with Google, then press Start Challenge.
2. Confirm the board appears and the timer starts immediately.
3. Confirm repeated Start activation cannot start a second timer.
4. Confirm tile presses increment moves and are recorded in order.
5. Change setup or select Casual during the run.
6. Confirm the forfeit dialog appears.
7. Continue Challenge and confirm the run remains intact.
8. Confirm forfeit stops eligibility and timing.

## Deterministic Daily board

1. Record the Daily board for one date, grid, and difficulty.
2. Reload and select the same bracket.
3. Confirm the same starting board is generated.
4. Change grid or difficulty and confirm a different board.
5. Confirm Casual New Puzzle remains random.

## Daily completion and local result

1. Solve a Daily puzzle.
2. Confirm Daily state becomes solved.
3. Confirm the win modal uses precise Daily time.
4. Inspect the relevant local key:

   ```text
   darkenn:daily:v2:<date>:<grid>:<difficulty>:daily-v1
   ```

5. Confirm it records schema version, full identity, reveal consumption, status, attempt count, best
   moves, best time in milliseconds, and completion time.
6. Reload and confirm the completed-today result remains visible.
7. Confirm Casual bests remain separate.

## Sprint 1 reveal persistence

### First reveal and refresh

1. Clear the current bracket's `darkenn:daily:v2:` key.
2. Enter Daily and confirm the button reads Start Challenge.
3. Press Start Challenge.
4. Before interacting with the board, inspect localStorage.
5. Confirm `officialRevealConsumed` is already `true`, `status` is `running`, and `attemptCount` is 1.
6. Reload, return to the same Daily bracket, and confirm:
   - the overlay says `Practice run. Today's official attempt has already been revealed.`
   - the button reads Start Practice
   - starting it does not restore leaderboard eligibility
   - `attemptCount` becomes 2

### Forfeit, completion, and setup isolation

1. Forfeit a running Daily and confirm the stored status becomes `forfeited`.
2. Return to the same bracket and confirm it remains practice-only.
3. Change grid or difficulty and confirm the new identity has an independent reveal record.
4. Solve a practice replay and confirm it may improve the local best but does not become official.
5. Confirm mode switches and setup changes never delete another bracket's reveal record.

### Legacy migration and failure behavior

1. Seed an old `darkenn:daily:v1:<date>:<grid>:<difficulty>` completion record.
2. Enter the same bracket and confirm a schema-v2 record is created.
3. Confirm the migrated bracket is practice-only.
4. Put malformed JSON in the schema-v2 key and reload.
5. Confirm the game does not crash and the reveal fails closed into practice.
6. In DevTools, temporarily make localStorage writes fail.
7. Confirm the board can still be played but the run is practice-only.

The browser is still not the final authority. Sprint 6 replaces this local commitment with an
authenticated server attempt.

## Sprint 2 generator contract

1. Run `node --test tests/dailyGenerator.test.mjs`.
2. Confirm all eight fixture brackets match their expected board, ordered source moves, and puzzle
   hash.
3. Confirm every fixture is binary, initially unsolved, and cleared by the existing solver.
4. Confirm changing the date or bracket changes the deterministic output.
5. Confirm the test that replaces `Math.random` with a throwing function still passes.
6. Review `docs/Daily_Generator_Server_Port_Contract.md` before implementing any Edge Function.
7. If a fixture drifts, stop. Do not update fixture values unless introducing a new generator
   version.

## Sprint 3 timer and completion contract

1. Enter Daily and leave the hidden overlay open for several seconds. Confirm the timer remains
   `00:00`.
2. Press Start Challenge rapidly more than once. Confirm one reveal, one running timer, and one
   attempt-count increment.
3. Background the tab for several seconds, return, and confirm elapsed time includes the background
   duration without speeding up.
4. Solve the Daily and confirm:
   - elapsed milliseconds freeze before the win animation
   - persisted moves equal the number of clicked cells
   - the ordered move sequence contains only valid board indexes
   - the local completion status is solved
5. Start another bracket, wait, and forfeit. Confirm the stored status is forfeited and no completion
   or submission candidate is created.
6. Replay a consumed bracket as practice, solve it, and confirm its local result persists while it
   remains ineligible for submission.
7. Review `docs/Daily_Completion_Transport_Contract.md` and confirm the future DTO contains no client
   score, rank, minimum moves, solved flag, eligibility flag, hint flag, or solver flag.

## Sprint 4a Google/Twitch Auth and player profile gate

### Fail-closed configuration

1. Leave the publishable-key placeholder in `src/authConfig.js`.
2. Load Darkenn and confirm Casual remains playable.
3. Select Daily and confirm:
   - the board remains hidden
   - the overlay explains that account sign-in is unavailable
   - pressing the primary action does not reveal the board or consume a reveal
4. Open the ritual menu and confirm account status never displays an email.

### Configured Google flow

Follow `docs/Google_OAuth_Setup.md`, then:

1. Select a Daily bracket while signed out.
2. Confirm the overlay shows `Sign in for official ranking`.
3. Confirm the official Google button renders.
4. Complete Google sign-in and confirm:
   - the selected bracket is restored
   - the board remains hidden
   - the profile form appears if no profile exists
   - no reveal record or attempt is created by the callback
5. Enter invalid names and confirm they are rejected:
   - fewer than 4 characters
   - more than 15 characters
   - spaces
   - punctuation
   - non-ASCII characters
6. Save a valid 4-15 character alphanumeric leaderboard name.
7. Confirm the action reads `Start Challenge`.
8. Refresh and confirm the session/profile survives.
9. Open the ritual menu and confirm it says account connected without showing an email.
10. Sign out while Daily is idle and confirm the board stays hidden.
11. Sign in, start a Daily, then open the ritual menu.
12. Confirm About, First Light, and Sign out remain focusable but show
    `Finish or forfeit the Daily Challenge first.` without changing the board.

### Configured Twitch flow

1. Select a Daily bracket while signed out.
2. Click `Sign in with Twitch`.
3. Confirm Twitch opens in a separate sign-in window and the main page remains on the Daily overlay.
4. Inspect `sessionStorage["darkenn:auth-intent:v1"]` before completing sign-in if possible.
5. Confirm it contains only mode, grid size, difficulty, and an internal return path.
6. Complete Twitch sign-in and confirm:
   - the popup returns through `/auth-callback.html` and closes
   - the selected bracket is restored
   - the board remains hidden
   - the profile form appears if no profile exists
   - no reveal record or attempt is created by the callback
   - the main page address bar never receives auth query parameters
7. Cancel Twitch sign-in and confirm Darkenn remains usable and the Daily board stays hidden.
8. Try an external or malformed return path and confirm it resolves to `/`.

### Email provider guard

1. Confirm Darkenn shows no email/password, magic-link, OTP, or password-reset UI.
2. Confirm Supabase Email provider is disabled for MVP, or document that email-only identities must
   be rejected by the backend before Sprint 6 can pass.

### Automated auth checks

```bash
node --test tests/authIntent.test.mjs tests/authSession.test.mjs
```

These tests freeze safe intent fields, path allowlisting, provider allowlisting, Google ID-token
exchange shape, Twitch popup redirect shape, signed-in restoration, configuration failure, sign-out, profile
validation, and OAuth URL cleanup.

## Current backend boundary

- Google/Twitch Auth and profile handling exist and require external provider configuration for live testing.
- Official Daily reveal uses `start-daily-attempt`.
- Official Daily solve uses `submit-daily-score`.
- Global Leaderboard opens the public rankings page.
- `src/supabase.js` and `src/scoreSubmission.js` must not load in the browser.

The only active browser Supabase client code must come from the new Auth/profile/Daily services.
No client-side direct table writes belong in the release branch.

---

# Future release gates

## Persistence

- Refresh after reveal never restores official eligibility.
- Storage failure marks the run practice-only.

## Google/Twitch Auth

- Casual and leaderboard reads work signed out.
- Daily board remains hidden until sign-in, profile completion, and explicit Start Challenge.
- OAuth return or Google ID-token exchange does not reveal or commit an attempt.

## Attempt service

- One official attempt per user and bracket.
- Concurrent tabs produce at most one official attempt.
- Network failure never grants eligibility.

## Sprint 6 start-daily-attempt

1. Deploy `supabase/functions/start-daily-attempt` with `SUPABASE_URL` and Supabase server secrets
   available only inside Edge Functions. Current projects expose `SUPABASE_SECRET_KEYS`; older
   projects may still use the legacy `SUPABASE_SERVICE_ROLE_KEY` fallback.
2. Sign in with Google or Twitch and confirm Start Challenge keeps the board hidden while the request
   is pending.
3. Confirm the first valid request returns an official attempt id, reveals the board, and starts the
   timer only after the server response.
4. Refresh or open a second tab for the same bracket and confirm later starts are practice-only and
   do not receive a submission-capable attempt id.
5. Confirm 4x4 Easy, unsupported generator versions, wrong UTC dates, signed-out sessions,
   anonymous sessions, email-only sessions, and missing profiles are rejected.
6. Simulate a network/function failure and confirm the board remains hidden and the timer stays at
   `00:00`.

## Score validation

- Server reconstructs the puzzle and replays moves.
- Unsolved, malformed, wrong-bracket, impossible-time, and reused-attempt submissions fail.
- Score, minimum moves, and rank are server-computed.
- `submit-daily-score` requires a signed-in Google/Twitch user, an existing `players` nickname, and
  a server-issued official `daily_attempts.id`.
- The browser must never send score, minimum moves, rank, nickname, solved state, hint state, or
  leaderboard eligibility as authoritative input.
- Exact network retries return the existing accepted score; changed retries for the same attempt are
  rejected and cannot improve the global leaderboard.
- Practice replays do not have a submission-capable attempt id and cannot write `daily_scores`.

## Sprint 8 Daily submission flow

1. Sign in with Google or Twitch, choose a leaderboard name, and start an official Daily.
2. Solve the Daily and confirm the win modal shows a Daily leaderboard submission state.
3. Accepted results show nickname, rank if available, moves, time, and score.
4. Refresh or trigger the exact same retry path and confirm the UI treats idempotent responses as
   already accepted, not as a second score.
5. Simulate a network/function failure and confirm local completion remains visible with a retry
   button.
6. Sign out after a retryable solved Daily, sign in as a different account, and confirm retry does not
   submit the old attempt.
7. Confirm Casual solves, First Light, practice Daily replays, forfeits, and assisted/ineligible runs
   never call `submit-daily-score`.

## Global Leaderboard

- The left-pane Global Leaderboard card is branded as `Hall of Calm`.
- The card shows a compact top-five all-time preview with `#`, `Player`, and `Score` columns.
- The bottom `Global Leaderboard` button opens `leaderboard.html`.
- Signed-out players can read it.
- Opening it leaves the current game page through normal navigation rather than an overlay.
- The MVP page has no visible date, grid, or difficulty filters.
- The top-right info icon explains that score rewards harder boards, fewer moves, and faster solves.
- Rows are ordered by score descending, then moves ascending, time_ms ascending, and created_at
  ascending.
- Columns appear in this order: Rank, Player, Date, Grid, Difficulty, Moves, Time, Score.
- Date values include the year.
- Score is the final column and is visually highlighted.
- Empty and loading states render without a Retry button.
- The empty state says `No official scores yet.` and `Finish a Daily Challenge to place on the
  Global Leaderboard.`
- No user_id, provider, email, attempt id, or move sequence appears in the UI or network payload.

## Sprint 10 sharing and deep links

1. Complete a Casual puzzle and press Share. Confirm the existing Casual share path still includes only
   `grid` and `difficulty` URL parameters.
2. Complete a Daily puzzle and press Share. Confirm the share text contains only date, grid size,
   difficulty, moves, and time.
3. Confirm the Daily share text and URL do not contain board data, solution data, move sequence, or a
   minimum-move vector.
4. Open a valid current Daily link such as
   `/?mode=daily&date=YYYY-MM-DD&grid=5&difficulty=hard&generator=daily-v1`.
5. Confirm the selected Daily bracket appears with the board hidden and no timer started.
6. Confirm the link does not authenticate, create a profile, call `start-daily-attempt`, call
   `submit-daily-score`, or consume local reveal eligibility.
7. Open a past-date Daily link and confirm it shows an ended/historical message instead of an official
   Start Challenge path.
8. Open unsupported generator, future-date, and invalid 4x4 Easy Daily links. Confirm they fail closed
   and do not reveal a board.

## Sprint 11 release hardening

1. Run `node --test tests/*.test.mjs` and confirm the release hardening tests pass.
2. Confirm Google and Twitch sign-in success, cancellation/error recovery, expired-session recovery,
   and sign-out. Email-only and anonymous sessions must not start official Daily.
3. Confirm browser source contains no Supabase service-role key, provider client secret, or debug log
   that prints Daily completion objects, move sequences, emails, provider profile names, or tokens.
4. Confirm `start-daily-attempt` and `submit-daily-score` reject oversized requests and unexpected
   fields, and `submit-daily-score` rejects overlong move sequences.
5. Confirm direct browser writes to `daily_attempts` and `daily_scores` fail, while signed-out reads
   of the public leaderboard still work.
6. Confirm two tabs starting the same Daily produce only one official attempt and one practice-only
   replay.
7. Confirm exact score retries are idempotent and changed retries for the same attempt are rejected.
8. Confirm sign-out/sign-in as another user cannot submit a previous user's solved attempt.
9. Confirm `docs/Production_Release_Runbook.md` is reviewed before Sprint 12.

Record dated pass/fail results for every sprint beyond Sprint 0.
