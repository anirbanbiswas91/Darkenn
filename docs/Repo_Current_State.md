# Repo Current State

> **Purpose:** the single source of truth for *what actually exists in the code today* — so agents and
> humans don't plan against features that aren't there. If you change what's wired, update this file in
> the same PR. Keep it factual and present-tense; put aspirations in the Design Document, not here.

_Last verified: 2026-06-10 against branch `feature/darkenn-ritual-menu-about`._

## TL;DR

Darkenn is a **shipped, single-player, offline-capable puzzle game**. Everything the player touches —
grid, difficulty, hints, timer, personal bests, onboarding, sound, win animation — works and is live.
**The leaderboard and Daily Challenge do not exist yet.** There is dormant leaderboard scaffolding in
the repo (`scoreSubmission.js`, `supabase.js`, a skeleton leaderboard panel) that is **not wired into
gameplay** and reflects an **older** design than the current roadmap.

## Stack & deployment (actual)

- **Frontend:** vanilla HTML/CSS/ES modules. No framework, no bundler, **no build step**, no runtime npm
  deps. `package-lock.json` exists but declares no packages.
- **Hosting:** Cloudflare. `wrangler.jsonc` serves the repo root as static assets
  (`name: "darkenn"`, `compatibility_date: 2026-06-06`, `nodejs_compat`). Deploy via `npx wrangler deploy`;
  CI auto-deploys on push to `main`. (Some older docs say "Pages" — treat Workers static assets as current.)
- **Live URL:** https://darkenn.pages.dev/
- **No CI tests / no linter** in the repo.

## What works (live, player-facing)

- **Core loop** — toggle a cell + 4 neighbours, win on all-off. (`board.js`, `main.js`)
- **Grid sizes 3–7, difficulties easy/medium/hard/expert.** (`config.js`)
- **Guaranteed-solvable generation** by applying N random clicks to a solved board, N scaled by
  difficulty. (`puzzleGenerator.js`)
- **Hints + minimum-move count** via a GF(2) Gaussian-elimination solver that finds a lowest-weight
  solution. (`solver.js`) Using a hint freezes the timer and flags the run (`usedHint`).
- **Timer** — integer seconds, starts on first real tile click, stops on solve. (`timer.js`)
- **Personal bests** — best moves / best time per `gridSize-difficulty`, plus total solved, in
  `localStorage`. Hint runs are excluded from bests. (`storage.js`)
- **On-tap bounce** animation, staggered by distance from the clicked cell. (`ui.js`)
- **Win flow** — ink-bloom transition then a win modal with run stats and a Share button
  (Web Share API → clipboard fallback). (`inkTransition.js`, `ui.js`, `main.js`)
- **Onboarding** — animated "First Light" tutorial with an anti-diagonal 3×3 board and a guided
  center → top-right → bottom-left solve. It owns the board frame before the live puzzle renders and is
  shown once (gated by `darkenn:onboarding:v1`). (`onboarding.js`)
- **Sound** — tile / solved / start cues, lazy-loaded after first gesture, with a page-anchored mute
  toggle in the website's top-right header corner (default on, pref in `darkenn:sound:v1`). It scrolls
  away with the header rather than floating over gameplay. (`sound.js`)
- **Ritual menu + About** — a separate page-anchored menu beside the sound control opens the full
  About Darkenn dialog or replays the First Light tutorial without clearing its completion key. The
  dialog covers the game, solver mathematics, Daily-ranking principles, privacy, fair play, and
  contact information. (`ritualMenu.js`, `onboarding.js`)
- **Accessibility** — `aria-*` on cells/stats/modals; every animation has a `prefers-reduced-motion` path.
- **Share-by-URL** — `?grid=&difficulty=` params hydrate state then are stripped from the address bar.

## What exists but is DORMANT (not wired into gameplay)

- **`src/supabase.js`** — creates a Supabase client, but `SUPABASE_ANON_KEY` is the literal placeholder
  `PASTE_YOUR_ANON_KEY_HERE`. Any real call would fail until a key is set.
- **`src/scoreSubmission.js`** — `ensurePlayer()`, `submitScore()`, `testConnection()`. **Imported nowhere
  in the live path.** In `main.js` the only caller (`handleScoreSubmission`) is commented out, and the
  function itself early-returns. Score is computed **client-side** here.
- **Skeleton leaderboard** — `ui.js#renderLeaderboard()` renders 3 empty "coming soon" skeleton rows and a
  `gridSize · DIFFICULTY` context label. No data fetch. `index.html` shows a `SOON` badge.
- **`src/confetti.js`** — present but **not imported by `main.js`** (the win uses `inkTransition.js`).
  Treat as possibly-dead; verify before relying on or editing it.

## ⚠️ Design drift to know about

The dormant scaffolding was built for an **earlier, casual-mode leaderboard**. The current roadmap
([Full_Design_Document.md](Full_Design_Document.md), [Tickets.md](Tickets.md)) supersedes it with a
**Daily-Challenge-first, server-verified** model. Concrete mismatches in today's code vs the target:

| Area | Today's code (`scoreSubmission.js` / old Master Doc schema) | Roadmap target |
|---|---|---|
| Time unit | `time_secs` (integer seconds) | `time_ms` (milliseconds, `performance.now()`) |
| Eligible grids | 3–7 (incl. 3×3) | 4–7 only; 3×3 excluded from rankings |
| Identity | `player_id, grid_size, difficulty` | `+ mode='daily' + puzzle_key (YYYY-MM-DD)` |
| Mode concept | none (casual only) | explicit `casual` vs `daily` |
| Score authority | computed in the browser | computed/validated in a Supabase Edge Function |
| Anti-cheat | `time_secs < moves*2` (in old doc) | move-sequence replay + `time_ms ≥ max(300, moves×120)` |

**Implication for agents:** do not treat `scoreSubmission.js` as the spec. When leaderboard work starts,
follow the tickets, which rebuild this layer to the Daily model. See
[Known_Issues_And_Followups.md](Known_Issues_And_Followups.md).

## State shape (today)

`state.js#createInitialState()` returns: `gridSize, difficulty, board, initialBoard, moves, started,
solved, hintIndex, usedHint, timerSeconds, generatedMoveCount, solutionMoves, solutionMoveCount,
initialSolutionMoveCount, bestMoves, bestTimes, totalSolved`.

Note: `main.js` references `state.usedSolver` in the dormant `handleScoreSubmission`, but `usedSolver`
is **not** defined in `createInitialState()` — harmless only because that code never runs. (Follow-up logged.)

## localStorage keys in use

| Key | Owner | Meaning |
|---|---|---|
| `darkenn_best_moves` | `storage.js` | `{ "3-easy": 4, … }` best moves per bracket |
| `darkenn_best_times` | `storage.js` | best time (s) per bracket |
| `darkenn_total_solved` | `storage.js` | lifetime solve count |
| `darkenn:onboarding:v1` | `onboarding.js` | `"complete"` once tutorial is seen |
| `darkenn:sound:v1` | `sound.js` | `"on"`/`"off"` mute pref (missing = on) |
| `darkenn_player_id` | `scoreSubmission.js` | **dormant** — anonymous player id |

## Branches & PRs (as of last verified date)

- `main` — production (auto-deploys).
- `feature/first-light-toggle-animation` — onboarding First Light animation + copy (open PR #25,
  rebased clean onto `main`).
- `fix/sound-newpuzzle-mute-button` — merged (PR #24).
- Recent merged work: sound effects (PRs #22/#23), mute-button sticky fix (#24).
- `fix/sound-toggle-fixed-corner-v2` — follow-up that removes the viewport-sticky behavior so the mute
  control no longer overlays gameplay while scrolling.
- `feature/darkenn-ritual-menu-about` — separate ritual menu, replayable First Light tutorial, and
  accessible About Darkenn dialog. No Daily or leaderboard runtime behavior is added.

## Asset cache-busting (current tokens)

`index.html` currently points at `styles.css?v=ritual-menu-r2-20260610` and
`src/main.js?v=ritual-menu-r1-20260610`; `main.js` imports `./onboarding.js?v=r14`,
`./ui.js?v=share-r2`, `./inkTransition.js?v=r3`. **These move every time the relevant file changes** —
re-read the files rather than trusting these exact strings.
