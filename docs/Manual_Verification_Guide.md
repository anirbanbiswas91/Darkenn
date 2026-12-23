# Manual Verification Guide

Darkenn has no npm build command. Browser verification is required.

## Setup

```bash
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

## Luminous Wave in the game

Use the [homepage](http://127.0.0.1:8000/) for these checks. Loopback unlocks Casual stages.
The [reference preview](#luminous-wave-reference) lets you inspect the same motion frame by frame.

1. In Full Light Casual, tap the center of 3×3 stage 10, then tap it again. Check that the
   neighboring lights fill from the shared edges and the second tap restores the original board.
   Look for four lines flowing outward over the bulbs, then inward on the second tap. Each
   shared edge should glow briefly. Repeat with keyboard input and check that focus remains
   visible and the tiles stay still. The game should have no playback controls.
2. On a larger stage, tap one position twice quickly, alternate adjacent positions and tap
   opposite corners. Every accepted tap should count immediately. Overlapping bulbs should
   reverse smoothly, distant waves should continue and the board should settle 450 ms after
   the last tap. Request Hint during a wave and check that the highlight remains on top.
3. In Half Light, try flat, each of the four sides and double folds. Tap a stack and immediately fold or
   unfold. The moving flap should show the latest lights. Check for one directional line and glow
   per affected edge, independent bulb changes and no trails on the inactive sheet. Test the fixed
   center on 7×7 and a four-layer interior stack on 8×8, including swipes at 320 and 390 px.
   Check the stronger bulb highlights and shadows in both styles. Look for a smooth handoff
   as the wave settles and unchanged lighting in First Light.
4. During motion, reset, switch stages or modes, resize the window and hide then restore the
   tab. Check for stale light or a stray win modal. Open First Light from the menu and verify
   its familiar Before and After demonstration. Enable reduced motion mid-tap and confirm that
   lights settle immediately and subsequent taps skip the wave.
5. Solve Full Light 3×3 stage 1 with a top-left tap. The timer freezes on the tap and the
   ink bloom begins once the 450 ms drain ends. Reduced motion skips this delay. A Half Light clear that
   requires a final unfold should finish after the flap settles without another tap delay.
6. Play Daily Practice in both styles. Check that a covered lobby never shows lights or trails.
   In [ranked staging](#ranked-daily-challenge), delay server replies. An accepted tap should
   animate immediately and a matching receipt should leave the wave uninterrupted. A corrected
   board or resumed attempt should appear without a second tap effect. The bloom starts at
   the later of two events, confirmation and the end of the winning wave. A delayed reconnect
   response after confirmation must leave the result open and the timer stopped.

## Luminous Wave reference

1. Open the [single-board preview](http://127.0.0.1:8000/prototypes/liquid-light/?study=final)
   with reduced motion off. Confirm 450 ms, 1× and a zoomed double fold on 8×8 Stage 3.
   The opening frame pauses where Directional Flow and Shared Edge Glow overlap.
2. Press Replay, then repeat at 0.25×. On the top-right tap, light travels left toward the
   neighbor gaining two lit bulbs and up from the neighbor losing four. Tap the same stack again
   to reverse both directions. Each shared edge should glow briefly, with no lines inside a stack.
3. Pause and toggle Zoom to see the full sheet at the same time. Check single folds and odd
   centers, then switch to flat Half Light and Full Light. With reduced motion on, taps settle immediately.
4. In the [7×7 double fold](http://127.0.0.1:8000/prototypes/liquid-light/?study=final&layout=both&size=7&scenario=mixed),
   replay row 3, column 3. Each neighbor keeps two lit bulbs. All four lines should shimmer in
   place while the tapped bulbs change radially and neighboring bulbs fill or drain in curved waves.
   Check the original dark bulbs at both zoom levels.
5. Compare the same outward tap in [Full Light](http://127.0.0.1:8000/prototypes/liquid-light/?study=final&layout=full&size=7&scenario=outward) and
   [flat Half Light](http://127.0.0.1:8000/prototypes/liquid-light/?study=final&layout=none&size=7&scenario=outward).
   At the default 450 ms duration, the center responds immediately. The four lines start fading
   in after 31.5 ms. At 0.25×, check that both boards use the same moving highlight over the
   bulbs and the same glow centered on each border as the folded example in step 2.
6. Replay a center, edge and corner tap in both flat styles.
   Check for four, three and two soft golden bands respectively, each centered on the border
   crossed by a line. On 8×8, check the two edges that cross the center hinges. The bands
   should fade on rapid taps and disappear at the final frame.

## Folded Light comparison

1. Open [Folded Light](http://127.0.0.1:8000/prototypes/liquid-light/?study=folded).
   Confirm Corner, Double fold, 8×8 and Stage 3. Click Zoom. The top-right tap changes the left
   neighbor from one lit bulb to three, and the lower neighbor from four to zero.
2. Compare the reference with Outward Pulse and Shared Edge Glow. Switch either title to
   Directional Flow. Check that it flows left and upward on the Corner example. Mixed should
   shimmer on balanced neighbors. Only the reference should draw branches inside a stack.
3. Choose 0.25×, replay and pause. Switch styles and toggle Zoom. The timer, speed, position and
   bulb shapes should stay constant. Repeat during playback and after several rapid taps. Check
   Previous frame, Next frame, Before, After, Reset and all six durations at all four speeds.
4. Inspect [the four-way stills](http://127.0.0.1:8000/prototypes/liquid-light/?study=folded#frames)
   at seven times. Try each size and orientation, including center lines on odd sizes. At 320 and
   390 CSS pixels, check the four mobile choices and the two-column frame study. With reduced
   motion on, taps should go straight to their result and stills should remain available.
5. Run Stress test on both desktop pairs and each phone style. Expect 100 taps and the same
   final board for identical inputs. Only combined work is comparable across desktop runs,
   since the original column also computes the common illumination. Run `node --test` for the
   complete suite, including the 256-position neighbor check.

## Liquid Light comparison

1. Open [the local preview](http://127.0.0.1:8000/prototypes/liquid-light/). The initial view pauses
   220 ms into Outward. Replay at 1×, then 0.25×. Reset restores the scenario. Tap any board and
   check that every visible variant responds together. Try keyboard activation and quick reversals.
2. Select Outward, Inward, Mixed, Birth, Absorb and Last light. On a 3×3 Full Light board these
   correspond to stages 10, 3, 11, 28, 58 and 1. Inspect Before, After and the single-frame controls.
   [Frame study](http://127.0.0.1:8000/prototypes/liquid-light/?scenario=inward#frames) shows all
   three variants at seven times scaled to the selected duration. Compare the endpoints with the
   static CSS board. Last light isolates the drain. The production win overlay is outside this study.
3. On Half Light, change between flat, left, top and both folds. Try 5×5 and 7×7 center positions
   and an 8×8 interior stack. Check the shaded area stays inactive, one stream crosses each seam and
   all layers settle independently. Change layouts or reset during motion to check for stale light.
4. At 320 and 390 CSS pixels, switch variants while paused. The selected tap and time should persist.
   Check both orientations, keyboard focus and that horizontal scrolling is unnecessary. With reduced
   motion enabled, taps settle immediately. Manual scrubbing and the stills remain available.
5. Run Stress test with the same pattern and interval across variants. Check the counter reaches
   100 even at 350 ms duration with a 500 ms interval. Switch tabs and verify no test keeps running
   in the background. Record the device, viewport, visible variants, p95 work and estimated missed
   frames. Compare device results separately from browser simulations.
6. Run `node --test`. Before deployment, verify the asset manifest includes
   `src/liquidField.js`, `src/liquidEdges.js`, `src/liquidBrush.js` and `src/liquidLight.js`
   and omits `prototypes/liquid-light/`.

## Ranked Daily Challenge

Use a separate test configuration and the nine launch brackets on a disposable backend for ranked QA.
On loopback, `preview=off` exercises normal campaign locks and disables sample rows. It does not
enable live Supabase. Production credentials are selected only on the two HTTPS production origins.

1. Switch from Casual to Daily in both styles. Check the board stays covered, the selector shows
   Full Light 4×4–7×7 and Half Light 4×4–8×8, and every size can be selected without Casual progress.
   The selected UTC date, style and size match Daily sharing; Hall of Calm and the Global Leaderboard rank all dates and grids for the active style by score.
2. Try Start signed out, then sign in with Google and Twitch. Confirm the chosen date and size survive
   sign-in, the leaderboard name is required, and neither status nor sign-in reveals the board or par.
   In Half Light, fold Right and Bottom, then tap a stack. Reload and resume in the same tab.
   Verify the top-left stacks, active controls, running clock and tap count. With session storage
   blocked, the display can use the default sides. Unfold and check the same underlying lights.
3. In each style, start the same grid in two tabs and verify both return the same attempt. Start
   two different grids with the same account and verify each has its own attempt. Reload, select
   either grid in the lobby, and check that Resume opens that grid. Forfeit one grid, check that its
   daily attempt stays used, and confirm the other grid can still resume. Verify that an unused grid
   still offers Practice while another grid has an active attempt.
4. Play through a lost response. Identical action batches keep the same sequence and result. Try a
   conflicting replay and check the client resumes the recorded board. Hints are disabled, Half Light
   ends only when unfolded and dark, and Practice does not write scores or consume an entitlement.
   Check that ranked fold actions identify the axis without the side and mirrored taps address
   the same underlying stacks. In both ranked play and Practice, try each side, clear a
   double-folded board and unfold one side. Check that
   neither action triggers a toast or ends the game. Unfold the second side to finish.
5. Check today's alternate Practice and yesterday's exact replay, stale links, an unavailable bracket,
   device-clock skew, and UTC rollover. Confirm the result displays exact par, the server score and
   millisecond-backed time, plus the global rank for that style. On the Global Leaderboard, higher scores rank first across all grids and dates without a date column or grid filter.
6. On mobile, check both style switches, the selected grid, no horizontal overflow, fold and unfold
   swipes, keyboard navigation, and reduced motion.
7. Without Supabase, select Full Light 6×6 in the undated Daily lobby and open Practice. Confirm
   the board has 36 cells and the ranked start stays unavailable.

### Staging the launch

Use the [clean launch plan](../tasks/production-launch-readiness.md) for V3. Keep test runs on
a disposable database. The live project retains its Auth settings and identities. Its game-data
reset is a separate production operation requiring approval at cutover.

Run `node --test tests/releaseAssets.test.mjs` and compare the actual Cloudflare upload with the
file entries in `.assetsignore`. Check all three pages, ES modules, audio and images on the preview.
Verify that the preview does not serve prototypes, scripts, SQL, documentation or private files.
Confirm browser requests use only the test project before attempting sign-in or ranked play.
With the default configuration on a Worker version URL, open Casual, Daily Practice, the full
leaderboard and the callback page. Verify no requests to the production Supabase host appear in
the Network panel, including after a refresh with `?preview=off`. Repeat on localhost, where
the default sample leaderboard should still work. Check real OAuth separately on approved origins.

1. Run `node scripts/verifyLaunchPostgres.mjs PATH_TO_PGLITE_DIST --show-baseline` with PGlite 0.3.15
   outside the repository. The [June baseline](../supabase/tests/prelaunch_schema.json) applies only
   before V3 installation on a disposable database. Production already has [all 13 migrations and
   daily-ranked v1](../tasks/phase-4-backend.md). Check the ledger against the [history test](../tests/launchMigrationHistory.test.mjs).
   Before schedule import, expect `challenge_unavailable` with no board for each of the nine status
   calls and an empty V3 leaderboard. Verify the legacy leaderboard remains readable. In staging,
   check both real providers and confirm the leaderboard exposes only solved results and public
   fields to signed-out and signed-in players, with no direct access to private tables.
2. Certify the schedule across 365 UTC dates. Keep the seed and bundle in a private directory
   outside the repository and deployed assets.

   ```text
   node scripts/validateLaunchStrategy.mjs --samples 10000
   node scripts/authorLaunchDaily.mjs --start YYYY-MM-DD --days 365 --shadow
   node scripts/authorLaunchDaily.mjs --start YYYY-MM-DD --days 365 --seed ABSOLUTE_SEED_FILE --out ABSOLUTE_BUNDLE_FILE
   node scripts/authorLaunchDaily.mjs --start YYYY-MM-DD --days 365 --verify ABSOLUTE_BUNDLE_FILE
   ```

   Load the verified JSON with the owner-only `private.import_daily_launch_schedule(jsonb)` function.
   Check `private.daily_launch_coverage(launch_date, 365)` returns no missing bracket. Retrying the same
   import retains its commitments. To extend, use the same seed and original start date, pass the
   previous bundle with `--history`, and set `--days` to the new total horizon.
3. On a disposable database, verify the reset requires all nine cutover brackets and starts ranked
   closed. Compare Auth users and identities before and after. Confirm the old competition and
   nicknames are cleared. Test profile setup with an existing login, then enable ranked in staging,
   record a result and confirm a repeated reset preserves the result, profile and release state.
4. Review the 4×4 Full Light rotation, performance against the measured previous release baseline,
   and the Half Light validation results before selecting the production cutover. Confirm the new standings are empty
   before opening the release. The owner switch can pause ranked play. Alert if
   `private.daily_launch_coverage(today_utc, 14)` returns missing brackets.

## Half Light

From the repository root on the feature branch, run `python -m http.server 8000 --bind 127.0.0.1`.
Open [Half Light on the local homepage](http://127.0.0.1:8000/?mode=fold) in a clean browser
profile. Count rows and columns from the top left of the visible stacks after folding.

1. **Entry.** Complete or skip First Light and confirm Half Light opens in the homepage board. Check
   direct entry, **Casual · Half Light** through the two selectors, and the redirect from
   `/prototypes/fold-the-night/`.
2. **First Fold.** Check four charcoal circles with 4×4 dot grids. Gold dots mark the left, right,
   top and bottom halves in that order. All four buttons (Left, Right, Top, Bottom) should be
   enabled, and both vertical and horizontal crease hinges should be visible. Hover or focus Left
   to check the board edge cue. Its charcoal tooltip and accessible name should read **Fold left side**.
   Press Escape to dismiss the tooltip. No native tooltip should appear. Touch taps should leave
   no tooltip behind.
   Activate Left. The gold dots fold onto the right half, a gold ring appears and the action changes
   to **Unfold left side**. The frame stays square and eight stacks occupy the right half. Right
   should disable with **Unfold left first**, while Top and Bottom stay enabled so double folding is
   allowed (fold Top to verify quarter stacking, then unfold Top back). Tap row 2, column 1, then
   press the active Left button to unfold and win in one move. Replay with Right and tap row 2,
   column 2 on the left half for the same result. Verify the recorded move count and Next Stage action.
3. **Chapter.** With `preview=off`, confirm only stage 1 is available at first and stage 2 opens on clear.
   Replay stage 1 and check Reset returns the flat starting board. Verify stage 12 unlocks both stage
   13 and 5×5. Each size has five pages of 12, Next Stage follows the active page, and 8×8 stage 60
   offers Back to Game. Stage share links respect campaign unlocks.
4. **Progress and stats.** Confirm Half Light shows the same stats as Full Light. Best Moves should
   show a dash before a puzzle's first clear and the player's fewest moves afterward. The preset
   target should be absent throughout play and on the win screen. Fold before tapping and check
   the timer stays at zero. Tap to start the timer, switch to
   Full Light, wait, then return. The folded position and move count should be preserved and the
   timer should resume without including the time spent in Full Light. Check that Reset clears the
   run timer and Hint freezes it. With preview off, clear a puzzle without hints and confirm its
   Best Time persists after reload. Reload into Half Light and check the active stage, completed
   entries, and best moves are restored. Check storage-blocked play for session-only progression.
5. **Hints.** Reset First Fold and press **Hint** before each action. Confirm the cue marks
   **Fold left**, then the stack at row 2, column 1, then **Unfold left**.
   Replay with Right and verify the hint and announcement point to row 2, column 2 and
   then **Unfold right**. Compare lights and moves before and after each hint.
   Confirm the bright violet border stays above adjacent tiles and
   matches Casual. It pulses three times, then stays visible, with a static outline under reduced
   motion. A screen reader announces the hint while the visible area stays clear. Confirm a dark
   folded board waits for the last unfold without a toast. Make arbitrary taps on a later puzzle and
   follow hints.
6. **Input and layout.** Switch between Full Light and Half Light at 1280×720 and 1440×900.
   The ornament, title, subtitle, mode switches and top of the board should stay aligned.
   Check that the fold row clears the footer. On desktop and at 320px and 390px, confirm
   the four 46px circles have equal gaps of at least 8px and span the centered 75% of the
   board width (208px minimum).
   Their hint outlines should stay clear and pagination buttons keep 44px targets. Swipe right to fold
   Left, left to fold Right, down to fold Top and up to fold Bottom.
   Reverse each swipe to open that side. Check that swipes add zero moves, a diagonal with no
   dominant axis does nothing, and the page scrolls outside the board.
   Pinch to zoom on the board and confirm no fold or tap registers. Repeat
   the first puzzle with Tab and Enter or Space, then with reduced motion. Check that dots and
   rings update immediately without motion on fold and unfold. Check focus, both light
   states in a stack's accessible name, the hint announcement, and the win modal return focus.
   On 4×4 stage 6, verify only Top and Bottom work. On stage 9, unfold before changing axes.
   On stage 13, test all four side combinations in both orders, then unfold either side first.
   The active quarter should lie opposite both chosen edges, with hints and light flowing on
   the visible stacks. At 5×5 and 7×7, check the
   single center tile, two-layer center positions, and four-layer outer stacks. At 8×8 confirm
   the bulbs stay readable, each visible tile is at least 24px wide, and the page fits the screen.
7. **Daily isolation.** In **Daily Challenge · Half Light** Practice, fold Right and Bottom.
   Confirm both circles have gold rings, then swipe to unfold one side. Only its ring should
   disappear. Check that folding adds no taps. Return to
   **Casual · Half Light**. Play, reset, and solve a campaign puzzle. Confirm these actions
   update only campaign progress and issue no ranked action or score request.
8. **Unlocked preview.** Open [all puzzles on the local homepage](http://127.0.0.1:8000/?mode=fold&preview=all).
   Select the 8×8 second page and enter stage 24 without completing earlier puzzles. Solve a
   preview puzzle and verify `Best Moves`, `Best Time`, and `Total Solved` update in the Stats
   card (without unlocking later sequential stages when returning with `/?mode=fold&preview=off`).
9. **Recessed hinges and animation.** Check the narrow matte seam on puzzle 1 and both seams on
   puzzle 13. On 5×5 and 7×7, check that the recessed finish spans each fixed center row or column
   and the bulbs remain easy to read where the hinges cross. Fold and unfold each side with buttons
   and swipes. Confirm the hinges stay in place in every layout and the flap pivots through their
   center. Toggle a side rapidly, then switch axes before the motion finishes. Check that all settled
   tiles are visible and folding adds zero moves. With reduced motion enabled, confirm the hinges
   stay visible and each layout appears immediately.

Check chapter targets, fold layouts, hints, unlocks and progress storage with
`node --test tests/foldTheNight.test.mjs tests/foldExpansion.test.mjs tests/foldView.test.mjs tests/foldAnimation.test.mjs`.
`node scripts/authorFoldExpansion.mjs` checks the published expansion against its authoring rules.
Run `node --test` and `git diff --check` before owner review.

---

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
2. Confirm no live board, Daily overlay, or mode selector appears behind the tutorial. Confirm the intro reads `Tap a light. It flips itself` / `and its four nearest neighbors:` / `Top, Bottom, Left & Right.` above `Tap your first light`, with `Diagonal lights stay untouched.` in smaller text below the button and no clipping at 320px, 390px, or desktop widths.
3. Complete center, top-right, bottom-left. At each step, confirm the bright violet outline sits
   above neighboring tiles, pulses three times, and stays visible. The neighbors should keep their
   quieter sage cue. Repeat with reduced motion and confirm the violet outline is static.
4. Check the First Light path starts at 0 of 3. The Before board should ring the same tile as the
   main board. At 0, 1 and 2 completed steps, check Center (3 → 6 lights), Top right (6 → 3)
   and Bottom left (3 → 0). At 3 of 3 the last comparison should stay visible. Confirm Before
   and After under the main grid follow the animation. In reduced motion only the static pair
   should remain. A wrong tap should leave both boards and the path unchanged. Check keyboard
   focus follows each next target.
5. At 320px and 390px, check the horizontal path and both miniature boards fit below the lesson.
   On desktop, check the guide fills the left card. Test both Casual and Daily entry.
6. Confirm Reset and Hint are disabled and skipped by Tab from the intro through completion.
   Check that only the heading and two buttons appear on the completed tutorial board.
   Use Replay Tutorial below Start Darkenn. Confirm the intro returns at 0 of 3 with the center
   preview and the game controls stay disabled. Complete again and press Start Darkenn. Verify
   Casual controls work again and Daily keeps its normal restrictions. Replay from the menu
   and skip. Confirm the campaign picker or Daily standings return without a Daily completion.

## Casual regression

1. Confirm **Casual · Full Light** is selected by default.
2. Press a corner, edge, and centre cell and verify orthogonal toggles.
3. Confirm timer starts on the first valid press.
4. Use Hint and confirm the bright violet border sits above adjacent tiles, even when hovering
   over a neighbor. Check that it pulses three times, then stays visible and the indicated cell
   remains clickable. Repeat with reduced motion and confirm a static violet border.
5. Reset and Next Stage reset moves and timer correctly. Next Stage becomes available on clear.
6. With `preview=off`, clear 12 distinct 3×3 stages and check that 4×4 opens with an unlock message.
   Switch to Half Light and check its own progress. At narrow widths, page through all 60 stages
   with the keyboard and check that the size controls and stage numbers remain visible.
7. On desktop at high pixel density and at 320 × 568, play Full Light 3×3 stage 3.
   Tap top right, wait a second, then tap bottom left. Try extra taps during the final drain.
   - Watch for a single smooth ink wash. The centered dialog should enter about 280 ms
     into the wash. Watch for three seconds to rule out flashes of the board behind it.
   - Check 3×3, stage 3/60, two moves and the frozen timer. Verify that focus stays in the
     dialog, the background stays still and Share references stage 3 and two moves.
   - Use Next Stage, solve again, dismiss and reset. Check for stale ink, stats or focus.
     Repeat with a reset during the winning wave. No delayed dialog should open.
   - Reload with preview disabled. Confirm the clear was saved once and the dialog stays closed.
8. Confirm the sound toggle works and the ritual menu lists About Darkenn, First Light Tutorial,
   and the account action.

Run `node scripts/authorCasualCampaigns.mjs --verify` to reproduce the checked-in catalogues.

## Legacy Daily mode and setup floor

The bracket-based Daily checks in this section and the following legacy sprint sections describe
the earlier release. For the new two-style flow use [Ranked Daily Challenge](#ranked-daily-challenge).

1. Use Hint in a Casual 3x3 Easy puzzle, then select Daily.
2. Confirm the setup moves to 4x4 Medium.
3. Confirm 3x3 and 4x4 Easy are unavailable in Daily.
4. Confirm the Daily overlay covers the board.
5. Confirm board cells cannot be pressed before Start Challenge.
6. Confirm Hint is unavailable and the Casual tile highlight has cleared.

## Legacy Daily reveal and timer

1. Sign in with Google, then press Start Challenge.
2. Confirm the board appears and the timer starts immediately.
3. Confirm repeated Start activation cannot start a second timer.
4. Confirm tile presses increment moves and are recorded in order.
5. Change setup or select Casual during the run.
6. Confirm the forfeit dialog appears.
7. Continue Challenge and confirm the run remains intact.
8. Confirm forfeit stops eligibility and timing.

## Legacy deterministic Daily board

1. Record the Daily board for one date, grid, and difficulty.
2. Reload and select the same bracket.
3. Confirm the same starting board is generated.
4. Change grid or difficulty and confirm a different board.
5. Confirm Casual New Puzzle remains random.

## Legacy Daily completion and local result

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
- Ranked lobby, reveal, resume, actions, forfeit, and practice use `daily-ranked`.
- Earlier bracket-based runs used `start-daily-attempt` and `submit-daily-score`. Their standings
  remain available in the Legacy archive.
- Global Leaderboard opens the public rankings page for the selected style.
- `src/supabase.js` and `src/scoreSubmission.js` must not load in the browser.

The only active browser Supabase client code must come from the new Auth/profile/Daily services.
No client-side direct table writes belong in the release branch.

---

# Legacy Daily release gates

These checks document the earlier bracket-based rollout. Use the ranked checklist at the top
of this guide for the two-style rollout.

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

## Legacy Global Leaderboard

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

In each style, open today's Daily Challenge. Check that the covered board shows the lotus and offers no Practice button, then start a challenge and verify the cover disappears. Open a past date and check Replay Board.

---

## Product Polish Sprint Checks

Run `node --test tests/*.test.mjs prototypes/liquid-light/*.test.mjs` (verifies `271/271` including `tests/releaseAssets.test.mjs` and `tests/releaseCacheParity.test.mjs`) and check the browser on `http://127.0.0.1:8000/`:

1. **Multi-viewport fit:** Confirm zero horizontal overflow (`scrollWidth <= innerWidth`) across `320×568`, `360×800`, `390×844`, `844×390`, `768×1024`, `853×480`, `1366×768`, `1440×900`, `1920×1080`, and `2560×1440`.
2. **Casual Hall of Calm & Darkenn Menu:** Confirm `Hall of Calm` appears directly below `Puzzle` in Casual `Full Light` and `Half Light` (and below `Stats` on `<= 820px` mobile), updating to the active style; open the top-right Darkenn menu (`#ritual-menu-button`) and confirm `"Global Leaderboard"` navigates to `leaderboard.html`, and `"About Darkenn"` locks background scrolling (`html.is-about-open`) and closes on `Escape`.
3. **First Light Onboarding & Touch Targets:** Clear `darkenn:onboarding:v1` at `390×844` and `320×568` portrait; confirm `#first-light-guide` renders cleanly below `.hero` and above `.tutorial-board` without overlapping `.corner-tools`, `"Skip"` pill & `"Tap your first light"` (`>= 44px` tall), and `500ms` dark celebration beat + sound before `"Start Darkenn"`.
4. **Daily Lobby, Nocturnal Footer & Cross-Tab Sync:** Switch to `Daily Challenge`; confirm `#daily-size-picker` renders inside `#daily-overlay` with the active grid size clearly highlighted in deep sage green with a golden border/glow (`0px` board-frame jump when toggling Casual ↔ Daily or `Full Light` ↔ `Half Light`), `#forfeit-modal` fits `"Continue Challenge"` and amber-outline `"Forfeit Daily"` cleanly inside their button bounds across desktop and mobile, `#twitch-signin-btn` renders calm matte purple, `.footer-band` renders nocturnal `#19232c`, toggling `#sound-toggle` syncs across open tabs via `storage` event, and switching Daily grid -> Casual -> Daily restores the chosen grid.
5. **Global Leaderboard & Callback:** Open `/leaderboard.html` (`1366×768` & `390×844`), confirm `"All-Time Daily Rankings · Across all grids & days"` subtitle persists, `Score`, `Grid`, `Taps`, `Par`, and `Ranked time` right-align cleanly without inner square `.score-cell` borders, and `?` scoring details closes on `Escape`. Open `/auth-callback.html` and verify standalone rendering with `0` `styles.css` or `brand-top-ring.webp` requests.
6. **Casual Stage Best, Half Light Title & Controls Icon:** Confirm `Controls` renders the circular `.card-icon.controls-icon` badge, switching to Half Light Stage 5 displays no stage-name subtitle under `Puzzle`, and clearing Full Light 3×3 Stage 1 + Half Light Stage 1 without Hints populates `Best Moves`, `Best Time`, and `Total Solved` immediately and persists across page reloads.
