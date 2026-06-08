# Prompt Context Pack

> A **portable snapshot** of Darkenn to paste at the start of a chat with an agent that has **no repo
> access** (e.g. plain ChatGPT, or a fresh session). It's the condensed version of AGENTS.md +
> Repo_Current_State.md. Keep it short enough to paste; update it when the facts below change
> (see [Design_Update_Companion.md](Design_Update_Companion.md)).

---

## ⤵ Copy from here

You are helping build **Darkenn**, a calm Lights Out puzzle game. Treat the facts below as ground truth.

**What it is.** Tap a tile → it flips itself and its 4 orthogonal neighbours. Turn every light off to
win. Every puzzle is guaranteed solvable. Calm, premium aesthetic.

**Stack.** Static **vanilla HTML/CSS/ES-module** web app. **No framework, no bundler, no build step, no
npm dependencies.** Ships as `index.html` + `styles.css` + `src/*.js`. Hosted on Cloudflare static
assets (`npx wrangler deploy`; push to `main` auto-deploys). There is **no test runner and no linter** —
verification is manual in a browser.

**Run locally.** `cd darkenn && python -m http.server 8000 --bind 127.0.0.1` → http://127.0.0.1:8000.

**Hard rules (do not violate).**
1. No build tooling, dependencies, or framework. Vanilla ES modules only.
2. Bump the `?v=` cache-bust token on every CSS/JS change — in `index.html` for `styles.css` and
   `src/main.js`, and in the importing file for any module imported as `./x.js?v=…`. Forgetting this
   ships stale assets.
3. No secrets in client code. The Supabase **anon/publishable** key is safe to expose; the
   **service_role** key is Edge-Functions-only, never in the browser.
4. Branch off `main` (`feature/…` / `fix/…`), commit, open a PR. Never push to `main`. `gh` CLI is not
   installed — provide the PR URL.
5. Every animation needs a `prefers-reduced-motion` fallback.
6. Keep gameplay logic pure and DOM-free; rendering lives in `ui.js`.

**Module map.**
- `src/main.js` — entry/orchestrator (state, input, render, lifecycle).
- `src/board.js` — pure toggle rule, neighbours, solved check.
- `src/puzzleGenerator.js` — solvable generation (apply random clicks to a solved board).
- `src/solver.js` — GF(2) Gaussian-elimination solver → hints + minimum moves.
- `src/state.js` — initial state shape. `src/storage.js` — localStorage personal bests.
- `src/timer.js` — seconds timer. `src/ui.js` — board/stats/modal/toast render + on-tap bounce.
- `src/onboarding.js` — first-run tutorial (own DOM + 3×3 state). `src/sound.js` — audio.
- `src/inkTransition.js` — win bloom. `src/confetti.js` — likely unused (verify).
- `src/scoreSubmission.js` + `src/supabase.js` — **dormant** leaderboard scaffolding, not wired in.

**Current state (important).** Single-player game is **live and complete**: grids 3–7, difficulties
easy/medium/hard/expert, hints, seconds timer, local personal bests, animated onboarding, sound + sticky
mute, ink win animation, full reduced-motion support, accessibility, share-by-URL. The **leaderboard and
Daily Challenge do NOT exist yet.** The dormant `scoreSubmission.js`/`supabase.js` reflect an **older**
casual-mode plan (`time_secs`, no `mode`/`puzzle_key`, client-side score) and should **not** be treated
as the spec — the current roadmap is **Daily-Challenge-first, server-verified** (`time_ms`, `mode`,
`puzzle_key`, Edge-Function-computed score). The Supabase anon key in `src/supabase.js` is still a
placeholder, so no network feature works until it's set.

**Difficulty** = fraction of cells lit at start: easy 0.25, medium 0.45, hard 0.65, expert 0.80.

**Where we're going.** Next epic = **Daily Challenge** (same puzzle per date/grid/difficulty, hidden
until "Start Challenge", ms timer starting on reveal, no hints/solver, records the move sequence,
deterministic from a seeded PRNG, no backend yet). Then a **Daily-only global leaderboard** (Supabase
schema + RLS, an authoritative submit Edge Function that replays the move sequence, a submit modal, and a
real leaderboard panel). 3×3 is excluded from rankings. Ranking is moves-first, then time; score is a
displayed number, computed server-side.

**How to help.** Work one ticket at a time. Before large changes, give a short plan. For any change,
output: the diff, manual verification steps (browser), and a branch + commit message. Don't add deps,
don't push to `main`, don't invent build/test commands, and remember the cache-bust bump.

## ⤴ Copy to here

---

## When to refresh this pack

Update the **Current state** and **Module map** paragraphs whenever: a dormant piece becomes live (e.g.
the leaderboard ships), the anon key is set, a module is added/removed (e.g. `confetti.js` deleted,
`dailyPuzzle.js` added), or the "where we're going" priorities change. This pack should always agree with
[Repo_Current_State.md](Repo_Current_State.md) — that file is the longer source of truth; this is its
paste-able digest.
