# MVP Technical Design

> *How* Darkenn is built today, and the technical plan for the next increment (Daily Challenge).
> Pairs with [Full_Design_Document.md](Full_Design_Document.md) (the *why*) and
> [Repo_Current_State.md](Repo_Current_State.md) (the *what exists now*). When this and the code
> disagree, the code wins — fix this doc.

## 1. Architecture at a glance

A static, dependency-free ES-module app. `index.html` loads `src/main.js` as a module; `main.js`
composes the pure logic modules with the DOM-facing render/UI modules. There is no framework, virtual
DOM, store library, or build step — just functions and a hand-rolled render call.

```
index.html ──► src/main.js (orchestrator)
                 │
   pure logic ───┼─ board.js · puzzleGenerator.js · solver.js · state.js · storage.js · timer.js
   side effects ─┼─ ui.js · onboarding.js · sound.js · inkTransition.js · authSession.js
   dormant ──────┴─ scoreSubmission.js · supabase.js · confetti.js
```

**Layering rule:** the pure logic modules never touch `document`, `window` (beyond feature-detect), or
`localStorage` except `storage.js`/`timer.js` which are still DOM-free. All rendering and event wiring
funnels through `main.js` → `ui.js`. Keep it that way.

## 2. Data flow (one move)

```
user clicks cell i
  └► ui.js cell handler → main.js handleCellClick(i)
       1. snapshot prevBoard
       2. board = toggleCellAndNeighbours(board, i, gridSize)   // pure
       3. diff changedIndices = prevBoard vs board
       4. playSound("tile")
       5. moves++, solved = isBoardSolved(board)
       6. if solved: stop timer, persist bests (storage.js)
       7. updateSolutionInfo()  → solver.js (next hint + min moves)
       8. renderGame({clickedIndex, changedIndices})  → ui.js renders + bounces changed cells
       9. if solved: playSound("solved") → inkTransition → showWinModal
```

State is a single plain object created by `state.js#createInitialState()` and mutated in place by
`main.js`. Rendering is **pull-based**: after any state change, `main.js` calls `renderGame()`, which
re-derives the DOM from state. `ui.js` rebuilds cell nodes only when the grid size changes; otherwise it
patches classes/aria in place and runs WAAPI bounce animations for the changed cells.

## 3. Module reference

| Module | Exports (key) | Notes |
|---|---|---|
| `config.js` | `APP_NAME`, `GRID_SIZE_OPTIONS`, `DIFFICULTY_CONFIG` | Difficulty = fraction of cells lit at start |
| `board.js` | `getNeighbourIndexes`, `toggleCellAndNeighbours`, `isBoardSolved`, `createEmptyBoard`, `countLightsOn` | Pure. The toggle rule lives here and nowhere else |
| `puzzleGenerator.js` | `generateSolvablePuzzle`, `getPuzzleMoveCount` | Applies N unique random clicks to a solved board; retries up to 12× to avoid an accidentally-solved board, with a forced-move fallback |
| `solver.js` | `solveBoard`, `getMinimumMoveCount`, `buildToggleMatrix`, `applySolution` | GF(2) Gaussian elimination → particular solution + nullspace basis → brute-forces the basis (`2^freedom`) for the **lowest-weight** (fewest-moves) solution |
| `state.js` | `createInitialState` | The whole in-memory state shape |
| `storage.js` | `loadLocalStats`, `saveLocalStats`, `updateStatsAfterSolve`, `getStatsKey`, `resetLocalStats` | Personal bests per `gridSize-difficulty`; all reads/writes guarded so storage failure never breaks play; hint runs don't set bests |
| `timer.js` | `createTimer`, `formatTime` | `setInterval` seconds timer; DOM-free |
| `ui.js` | `renderBoard`, `renderStats`, `showWinModal`, `hideWinModal`, `bindModalHandlers`, `showToast`, `setStatusText` | Caches DOM refs at module load; owns the public leaderboard dialog + on-tap bounce |
| `onboarding.js` | `createOnboarding` | Self-contained tutorial: own `#onboarding-root` DOM, own 3×3 board, own phase machine (`intro → firstTap → solve → complete`). Never mutates real game state |
| `sound.js` | `playSound`, `isSoundEnabled`, `toggleSound`, `setSoundEnabled`, `initSounds` | All audio config in one place; lazy `Audio` creation; clones the tile sound for rapid replays |
| `inkTransition.js` | `playInkTransition`, `resetInkTransition` | Win bloom; SVG-filter version + GPU-cheap mobile variant |
| `authConfig.js` | Supabase URL, public-key placeholder, redirect allowlist | No secrets; exact preview origins only |
| `authIntent.js` | Safe OAuth intent storage and path validation | Stores bracket intent only; never board/attempt/eligibility |
| `authSession.js` | Supabase PKCE session lifecycle | Dynamically loads pinned `@supabase/supabase-js@2.108.1` |
| `main.js` | — (entry) | Wires buttons, input, render, lifecycle, share, panel-height sync, onboarding handoff |

## 4. Puzzle generation & solving

- **Generation** is intentionally simple and always-solvable: start solved, apply
  `round(gridSize² × difficultyFraction)` unique random clicks (min 1). Because each click is a valid
  move, the result is reachable and therefore solvable. Retries guard against landing back on solved.
- **Solving** models the board as `A·x = b` over GF(2), where `A` is the toggle matrix (which presses
  affect which cells). Row-reduce to find a particular solution plus a nullspace basis; the puzzle may
  have `2^k` solutions (k = number of free variables), so it enumerates all `2^k` and keeps the one with
  the fewest presses. That fewest-press count is the **minimum moves** benchmark; its first cell is the
  **hint**.
- **Complexity note:** enumeration is `O(2^k)`. For the 3–7 grids shipped, `k` is small enough to be
  instant. Larger grids (not planned) would need a smarter search.

## 5. Rendering & animation

- `renderBoard` rebuilds nodes only on grid-size change; otherwise patches class/aria and animates.
- On-tap **bounce**: changed cells scale-pulse via WAAPI, staggered by Manhattan distance from the
  clicked cell (`dist × 80ms`), `180ms` each. Lit-up vs dimmed get different keyframes. Skipped under
  reduced motion.
- Onboarding animations are **CSS keyframe loops** (no per-frame JS) plus a few WAAPI bounces, all with
  reduced-motion fallbacks.
- **Cache-busting is part of the render contract:** any CSS/JS edit must bump the `?v=` token (see
  [AGENTS.md](../AGENTS.md) rule 2). This is manual today and easy to forget.

## 6. Persistence

`localStorage` only. Keys are namespaced/versioned (see
[Repo_Current_State.md](Repo_Current_State.md#localstorage-keys-in-use)). All access is wrapped in
try/catch and feature-detected, so private-mode or disabled storage degrades gracefully to in-memory.

## 7. Deployment

Cloudflare static-asset serving via `wrangler.jsonc` (`assets.directory = "."`). `npx wrangler deploy`
ships it; pushing to `main` auto-deploys through the GitHub integration. No server, no env vars required
for the current single-player game. (The future leaderboard adds Supabase + an Edge Function — those
introduce the only server-side surface.)

---

# Next increment — Daily Challenge (technical plan)

This is the design for the next epic. It introduces **no backend** until the final PRs. Build it as
the ordered tickets in [Tickets.md](Tickets.md). Keep Casual mode's behaviour unchanged throughout.

## D1. Mode & state

Add `gameMode: 'casual' | 'daily'` plus Daily-only fields to state:
`challengeStarted, challengeStartedAt, runStartedAt, runEndedAt, usedSolver, leaderboardEligible,
puzzleKey, moveSequence[]`. Switching mode resets the current run. A mode selector sits near puzzle
setup.

**Daily run lifecycle:** select Daily → board hidden + "Start Challenge" CTA → on Start, reveal board
and start the ms timer → hints/solver disabled → on solve, freeze, assemble completion payload.

## D2. Deterministic generation

Daily uses the canonical identity
`daily|YYYY-MM-DD|grid|difficulty|daily-v1`. To preserve the original output, the frozen `daily-v1`
PRNG seed input remains
`darkenn-daily-v1:${puzzleKey}:${gridSize}:${difficulty}`. The browser uses dependency-free unsigned
32-bit `djb2` and exact `mulberry32` arithmetic. Casual keeps unseeded random.

`tests/fixtures/daily-v1.json` freezes exact boards, ordered source moves, and diagnostic hashes for
representative 4x4 through 7x7 brackets. The future Edge Function must pass every fixture under the
rules in `Daily_Generator_Server_Port_Contract.md`. Any algorithm change requires a new generator
version rather than editing `daily-v1`.

## D3. Millisecond timer + move sequence

The timer tracks `performance.now()` deltas and exposes `time_ms`; `Date.now()` is audit metadata
only. Casual starts on the first valid tile click. Daily starts only after reveal commitment. Solve
and forfeit stop and sample the timer before visual transitions. Duplicate starts cannot create
multiple intervals.

Every Daily index is validated before board mutation. `moves` derives from the ordered
`moveSequence`, so `moves === moveSequence.length` is an invariant.

## D4. Completion payload (still no backend)

`src/dailyCompletion.js` validates the local solved run and serializes the future snake_case network
DTO. The DTO contains only mode, Daily identity, ordered moves, elapsed milliseconds, and a
server-issued attempt ID. It excludes client score, rank, minimum moves, solved state, eligibility,
and assistance flags. See `Daily_Completion_Transport_Contract.md`.

On a clean Daily win, build and (for now) log/store locally:

```json
{
  "mode": "daily", "puzzle_key": "2026-06-08", "grid_size": 5, "difficulty": "hard",
  "move_sequence": [12, 7, 18], "time_ms": 42370, "used_hint": false, "used_solver": false
}
```

Persist reveal consumption, attempt status, and local bests under:

```text
darkenn:daily:v2:<date>:<grid>:<difficulty>:<generator_version>
```

The reveal-consumed flag is written before board visibility. Only the first durable reveal is locally
official; later attempts and any storage-failure path are practice-only. Existing
`darkenn:daily:v1:<date>:<grid>:<difficulty>` completion records migrate as already consumed.

## D5. Backend (final PRs)

Before the data model, Sprint R4 adds Google Auth as the identity boundary. Casual and future public
leaderboard reads remain signed-out. Daily may be selected while signed out, but its hidden board
cannot be revealed. OAuth persists only a validated bracket and internal return path; successful
callback restores that setup and still requires a separate Start Challenge action. The stable
internal identity is `auth.users.id`; Google email is never a public leaderboard identifier.

- **Schema** (`players`, `daily_attempts`, `daily_scores`) using the **Daily** shape: `time_ms`, `mode`, `puzzle_key`,
  `grid_size 4–7`, `move_sequence int[]`, unique `(player_id, mode, puzzle_key, grid_size, difficulty, generator_version)`,
  rank index on `(mode, puzzle_key, grid_size, difficulty, generator_version, moves, time_ms, created_at)` filtered to
  non-hint/non-solver rows. RLS: public read; **writes only via Edge Function**.
- **Submit Edge Function:** reject `grid_size = 3`; recreate the daily board from the seed; replay
  `move_sequence`; verify solved; compute moves, min-moves, score; enforce the soft time guard; upsert
  personal best; return rank. Holds the `service_role` key — **never** ship it to the client.
- **Submit modal + leaderboard UI:** opt-in after a clean Daily win (4×4+, no hint/solver); leaderboard
  fetches public rows sorted moves→time through the safe public view.

> ⚠️ The dormant `scoreSubmission.js`/`supabase.js` target the **old** casual schema (`time_secs`, no
> mode/puzzle_key, client-side score). The Daily tickets rebuild this layer; don't extend the old code —
> see [Known_Issues_And_Followups.md](Known_Issues_And_Followups.md).
