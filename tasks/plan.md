# Darkenn V3 phased implementation plan

The current implementation scope ends with local verification. Supabase staging, release checks,
and the production cutover are deferred to the [future rollout checklist](../docs/Manual_Verification_Guide.md#staging-the-launch).

Requirements source is `Darkenn_V3_PRD_v1.1.md`, dated 8 December 2026. The plan applies to standard Global Challenge, called Full Light in this checkout. The launch starts with empty standard standings. Existing player accounts, profiles, Casual gameplay and personal records, and all Half Light gameplay, API behaviour, scoring, and data are outside the reset. The [implementation checklist](todo.md) maps the phases to the PRD tickets.

## Phase 1 · Establish the standard-only boundary

- Capture the current test and staging baselines. This checkout passes 179 Node tests. It contains both the V1/V2 standard Daily path and the later scheduled Full Light path, so the PRD’s audit of `main` is a starting point. Inventory the deployed schema, RPCs, grants, endpoints, clients, storage, and foreign keys before naming anything in the cutover migration.
- Isolate V3 at `Daily + full-light`. Retain shared auth and profile lookup, standard board rules, and reusable UI elements. Give V3 its own controller, server entry point, and release switch. The current shared system encodes one attempt per style per day and a 1–100 score. V3 needs one attempt per user, UTC date, and standard grid, with millisecond timing and a different score.
- Identify both old standard data paths. The legacy `public.daily_attempts` and `public.daily_scores` are standard-only in this checkout. The newer `private.daily_ranked_attempts` contains Full Light and Half Light rows and is the source for both ranked scores and season totals. Protect every Half Light row and its shared constraints and contracts. Preserve any stored canonical board reservations consumed by Half Light authoring. Inventory the optional old-generator input to `scripts/authorRankedDaily.mjs` before removing the generator. If needed, materialize the same historical reservation keys as private operational input and verify the exclusion set is identical.

**Exit check.** Account, Casual, and Half Light reference flows are recorded. Every candidate for deletion or retirement has a verified standard-mode discriminator and dependency list. Existing checkout work is accounted for before choosing the implementation base.

## Phase 2 · Certify the mathematics and prepare the schedule

Reuse `src/board.js` and `src/solver.js` through a strict standard-only input boundary. Calculate exact par `P = min wt(x)` with `Ax = b` over GF(2). Create a separate test oracle that enumerates the `2^n` possible first-edge masks. Generate boards as `b = Au` and reject zero, including a nonzero press vector in the kernel. Use row masks for recurrence and replay resulting index sequences with the standard toggle engine.

For down, up, right, and left, run the single pass with first-edge mask zero. If it fails, use the cheapest full second pass from a size-specific residual lookup on the resulting board. Enumerate every first-edge mask on the zero board to build the lookup. Break correction ties by ascending mask and use row-major scans. Count both physical passes, including repeated presses of the same cell. A single-pass solve ends the sequence. The minimum cost over the four directions is `C`. Use `R = C/P` and `Δ = C − P`, with integer cross-products for gates and tier classification.

| Grid | Minimum `P` | Minimum `R` | Minimum `Δ` | All four single passes must fail |
| --- | ---: | ---: | ---: | --- |
| 4×4 | 3 | 2.0 | 4 | 4×4 exception |
| 5×5 | 6 | 2.5 | 6 | Yes |
| 6×6 | 9 | 2.5 | 8 | Yes |
| 7×7 | 12 | 2.5 | 10 | Yes |

- **4×4.** Exhaust all 65,536 press masks. Verify 4,095 nonzero solvable boards, single-pass success in every direction for each, and exactly 32 eligible boards across nine rotation/reflection classes with one Expert board. Freeze a deterministic 32-board rotation, with no exact repeat within a cycle and adjacent equivalent classes avoided where feasible, including cycle boundaries. Plan for repeats across cycles and describe them accurately. The PRD calls for product approval of that policy before production.
- **5×5 through 7×7.** Benchmark the proposed uniform source-count ranges of 6–9, 9–14, and 12–18 against broader sampling. Use deterministic versioned seed inputs and Fisher–Yates selection without replacement, then take the first eligible candidate meeting the diversity rules. Benchmark the proposed 512-attempt offline budget before freezing it. Source count has no authority over par. Check exact and recent symmetry repeats where feasible. Keep a private, prevalidated strict fallback for every size and allow documented qualified reuse when required. A missing or invalid fallback makes the bracket unavailable and raises an alert.
- Prepare the official catalogue offline. Freeze the algorithm, tie-breaks, versions, canonical serialization and board commitment. Store the server-owned board, commitment, exact par, policy metrics, tier, and selection source for each `standard | daily | UTC date | grid | daily-v3` identity. Validate before import and make date/grid commitments immutable. Store schedule exports, fallback boards, seeds, and diagnostics outside the repo and served assets. Keep current-day Practice separate from official boards and support replay after cutoff under the current practice policy.

**Exit check.** All five PRD fixtures, negative fixtures, lookup minimality, physical-replay and symmetry invariants, integer boundaries, and exhaustive 3×3/4×4 par checks pass. Cross-check par, all four chase results, classification and acceptance against an independent oracle for at least 10,000 candidates per 5×5–7×7 grid. Replay every returned optimal solution. Verify strict fallback and fail-closed behaviour under forced exhaustion and corrupt inputs.

## Phase 3 · Deliver the official attempt and score end to end

- Add dedicated standard V3 Supabase records for puzzles, attempts, and scores. Link attempts to the immutable puzzle and commitment. Enforce one official board per UTC date/grid, one entitlement per account per UTC date/grid, and one score per attempt. Permit the documented repeated 4×4 patterns on different dates. Bind private tables and write RPCs to the server and expose a narrow leaderboard read surface with no board or solution details.
- Resolve server UTC date, grid, version and canonical puzzle before a ranked start. Lobby status keeps the board covered and carries an opaque puzzle reference for stale-state checks. Check this reference and the client contract before committing eligibility. Keep the board hash private until reveal to prevent identifying a 4×4 board from the small catalogue. Use an atomic start and return the same attempt on retry. Resume, append or submit, and forfeit stay bound to that stored attempt and its owner.
- Preserve the validated timing and eligibility lifecycle of the scheduled challenge. Keep elapsed time in positive integer milliseconds for V3. Finalize atomically against the committed initial board. Validate identity, day, bounds, sequence length and ownership, count repeated physical presses, and replay to all dark. Verify exact par and reject invalid time, `M < P`, stale attempts, or conflicting retries. Identical retries return the existing result. Practice has no ranked write path.
- Compute `daily-score-v3` on the server as `round(base[n] × (P/M) ÷ log₂(time_ms/1000 + 2))`, with bases **15,000 / 22,000 / 30,000 / 40,000** for 4×4 through 7×7. Round once. Rank the same date/grid/puzzle by moves, elapsed milliseconds, completion timestamp, then stable ID. Store both version identifiers. The launch uses bracket standings and the existing top-five preview. A cross-grid aggregate is outside the launch plan.

**Exit check.** Run Supabase integration and access-control tests for concurrent starts on the same and different grids, mismatch before entitlement, stale/expired or cross-account requests, resume, forfeit, offline retries, commitment checks, forged scores, and invalid move logs. Verify that 9 moves outrank 10 on the same board and that fixture A produces 3,695 and 1,344 at 60 seconds, plus 1,600 for 22 moves at 30 seconds. At equal time, the unrounded score fraction must be exactly `P/C` within floating-point tolerance.

## Phase 4 · Wire grid-only entry, results and standings

- Reuse the existing standard Global Challenge entry point and make 4×4, 5×5, 6×6, and 7×7 the only choices. Remove the old difficulty controls, layout space and messages from that flow. Show the UTC date, selected grid, and **Begin Challenge**. Use the PRD copy, “One puzzle per grid, every day. Make every move count.” Keep the board covered until an eligible start and show par with the verified result. Preserve authentication, nickname selection, ranked no-hint rules, timer, resume/forfeit, and Practice.
- Scope OAuth return, browser state, share links and result identity to the V3 standard date/grid. Refresh the current-day lobby at server UTC rollover and on return after a missed rollover. Keep dated V3 links pinned. An old standard link shows an expired or refresh message and offers the V3 selector. Ignore or clear only obsolete standard attempt/result entries and old standard auth intents. Existing user sessions and other modes’ storage stay in use.
- Point Hall of Calm and the standard Global Leaderboard to the selected V3 bracket. Show grid, date, moves, par, time, score and rank when available. Use mode-specific scoring copy. Retire the standard archive, its preview queries, and the obsolete standard sample standings. Remove the unreachable standard V1/V2 generators, submit/start clients and legacy share or storage paths after checking consumers. Preserve the Half Light leaderboard contract, demo fixtures and copy relevant to its scoring. Bump HTML and versioned import cache tokens for changed assets.

**Exit check.** Walk through the complete game and standings on mobile and desktop, including keyboard access, reduced motion, selector switching, sign-in return, old links and stale clients, midnight with a skewed device clock, offline retry, reload and play-again. Check the build has no pre-start board data or deployable private catalogue. Compare Casual and Half Light against their existing tests and manual baseline.

## Phase 5 · Local shadow validation

- Verify the local generator and independent mathematical oracle. The two-style shadow run covers **365 consecutive UTC dates across nine brackets**, with separate ranked and Practice boards. Exercise strict fallback and verify the cycle rules. Record the results in the [mathematical research notes](../docs/Half_Light_Mathematical_Research.md).
- Run the repository tests, local browser checks, and embedded PostgreSQL and Edge adapter rehearsal. Check immutable commitments, valid ranked results, stale attempts and reset replay. The rehearsal uses a disposable local database.

## Future production rollout

The [clean launch plan](production-launch-readiness.md) governs the production reset scope. Keep the existing project and Auth identities. Use the [future rollout checklist](../docs/Manual_Verification_Guide.md#staging-the-launch) for sign-in, reset rehearsal, performance, alerts and the authorized UTC cutover.

The quality promise is limited to the physical chase procedures in the PRD. At equal times their best simulated score is at most half of par score on 4×4 and at most 40% on 5×5 through 7×7. Exact solvers can still reach par, and the score never infers a player's method.
