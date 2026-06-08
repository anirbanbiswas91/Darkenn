# Tickets

> The roadmap as **small, independently shippable, verifiable units of work.** Each ticket is sized so
> one agent (Codex/Claude) can do it in one focused pass and a human can verify it by hand. Hand a ticket
> off with [Codex_Ticket_Handoff_Template.md](Codex_Ticket_Handoff_Template.md); verify with
> [Manual_Verification_Guide.md](Manual_Verification_Guide.md).

## How to use this file

- Tickets are grouped by **epic** and ordered. Within the Daily epic, **finish a PR before starting the
  next** — later tickets assume earlier ones.
- Status keys: `TODO` · `IN PROGRESS` · `IN REVIEW` · `DONE` · `BLOCKED`.
- Every code ticket implies: branch off `main`, bump cache-bust tokens, add a manual check, open a PR
  (no direct push to `main`).
- Keep tickets honest about scope. If a ticket grows, split it.

## Conventions for a good ticket

```
ID · Title · Status · Branch
Goal:        one sentence — the player/agent-visible outcome
Scope:       what's in
Out of scope: what's explicitly NOT in (prevents creep)
Files:       the files you expect to touch
Acceptance:  bullet checklist a human can tick off
Verify:      pointer into Manual_Verification_Guide.md
Depends on:  ticket IDs
```

---

# Epic A — Documentation & housekeeping

### A1 · Author the documentation set · DONE
**Goal:** ship AGENTS.md, README, and the `docs/` set grounding all future work.
**Files:** `AGENTS.md`, `README.md`, `docs/*.md`. **Acceptance:** all listed docs exist and cross-link;
README links the set; AGENTS rules match reality. **Verify:** read-through.

### A2 · Resolve leaderboard-scaffolding drift decision · TODO
**Goal:** decide and record whether dormant `scoreSubmission.js`/`supabase.js` get **rebuilt** (Daily
model) or **deleted now** to avoid confusion.
**Scope:** a short decision note appended to [Known_Issues_And_Followups.md](Known_Issues_And_Followups.md);
optionally delete dead code. **Out of scope:** building the new leaderboard. **Acceptance:** decision
recorded; if deleted, no live import breaks (it's already unimported). **Depends on:** A1.

### A3 · Confirm/remove `confetti.js` · TODO
**Goal:** determine if `src/confetti.js` is still used; remove if dead.
**Scope:** grep for imports, verify win path uses `inkTransition.js` only, delete or document.
**Acceptance:** repo has no unreferenced module, or a comment explains why it's kept. **Verify:** win a
puzzle — animation unchanged. **Depends on:** A1.

### A4 · Add `usedSolver` to initial state · TODO
**Goal:** `state.js#createInitialState()` should define `usedSolver: false` (currently referenced but
undefined in dormant code). **Scope:** one line + ensure nothing regresses. **Acceptance:** state shape
includes `usedSolver`; game plays identically. **Depends on:** A1.

---

# Epic B — Daily Challenge (no backend)

> Implements the Daily mode end-to-end on the client. **No Supabase.** Casual behaviour must stay
> byte-for-byte the same. Design: [MVP_Technical_Design.md#next-increment--daily-challenge-technical-plan](MVP_Technical_Design.md).

## PR1 — Daily mode foundation · branch `feature/daily-mode-foundation`

### B1 · Mode state + selector · TODO
**Goal:** introduce `gameMode: 'casual' | 'daily'` and a UI toggle near puzzle setup.
**Scope:** add mode to state; render a Casual/Daily selector; switching mode resets the run; default
Casual. **Out of scope:** hiding the board, deterministic puzzles, timer changes. **Files:** `state.js`,
`main.js`, `index.html`, `styles.css`, `ui.js`. **Acceptance:** selector toggles mode; Casual unchanged;
switching resets moves/timer/board. **Verify:** MVG §Daily-B1. **Depends on:** A1.

### B2 · Daily pre-start gate (hide board + Start Challenge) · TODO
**Goal:** in Daily, hide the puzzle until the player taps **Start Challenge**; show the Daily copy.
**Scope:** pre-start overlay/cover; Start CTA reveals the board; disable Hint and (future) Solver in
Daily; Daily overlay theme. **Out of scope:** ms timer, seeding, payload. **Files:** `main.js`,
`index.html`, `styles.css`. **Acceptance:** Daily board hidden pre-start; revealed only after Start;
hints disabled in Daily; Casual still hint-enabled. **Verify:** MVG §Daily-B2. **Depends on:** B1.

## PR2 — Deterministic daily puzzles · branch `feature/daily-seeded-puzzles`

### B3 · Seeded PRNG + deterministic generation · TODO
**Goal:** the same `date + grid + difficulty` always yields the same Daily board.
**Scope:** add a tiny dependency-free seeded PRNG (xmur3/mulberry32); seed from
`darkenn-daily-v1:<puzzle_key>:<grid>:<difficulty>`; route Daily generation through it; add
`generator_version`. Casual stays unseeded. **Out of scope:** server reproduction (documented, not
built yet). **Files:** new `src/dailyPuzzle.js` (or extend `puzzleGenerator.js`), `main.js`.
**Acceptance:** reloading keeps today's Daily board identical; different date/grid/difficulty differ;
Casual still random. **Verify:** MVG §Daily-B3. **Depends on:** B2.

## PR3 — Millisecond timer + move sequence · branch `feature/daily-timer-move-sequence`

### B4 · `performance.now()` timer + ms storage · TODO
**Goal:** track authoritative `time_ms`; keep display elegant; Daily timer starts on reveal.
**Scope:** refactor `timer.js` to ms; add `formatSeconds(ms)` → `42.37s`; Daily starts on reveal and
can't double-start; Casual keeps first-click start and `mm:ss` display; ensure local bests still work.
**Files:** `timer.js`, `main.js`, `ui.js`. **Acceptance:** internal time is ms; no double-start; Casual
unchanged; win modal shows `s.ms` for Daily. **Verify:** MVG §Daily-B4. **Depends on:** B3.

### B5 · Record move sequence · TODO
**Goal:** capture every clicked index in Daily into `state.moveSequence`.
**Scope:** push index on each valid Daily move; reset on new run. **Files:** `state.js`, `main.js`.
**Acceptance:** `moveSequence` matches actual taps; empty in Casual or before start. **Verify:** MVG
§Daily-B5. **Depends on:** B4.

## PR4 — Daily completion payload (local) · branch `feature/daily-completion-payload`

### B6 · Build + persist completion payload · TODO
**Goal:** on a clean Daily win, assemble the submission payload and store completion locally.
**Scope:** build payload (mode, puzzle_key, grid, difficulty, move_sequence, time_ms, flags); persist
under `darkenn:daily:v1:<date>:<grid>:<difficulty>`; multiple local attempts allowed, keep best.
**Out of scope:** any network call. **Files:** `main.js`, `storage.js`. **Acceptance:** payload is
correct and complete; refresh preserves "completed today"; onboarding/tutorial never counts as Daily;
Casual stats untouched. **Verify:** MVG §Daily-B6. **Depends on:** B5.

---

# Epic C — Global leaderboard (Supabase, Daily-only)

> Adds the only server surface. **Server is authoritative** for score, min-moves, solved-state, and
> eligibility. Daily schema (`time_ms`, `mode`, `puzzle_key`) — **not** the old casual one.

## PR5 — Schema + RLS · branch `feature/daily-leaderboard-schema`

### C1 · Supabase schema, indexes, RLS · TODO
**Goal:** create `players` + `scores` (Daily shape) with rank index and RLS.
**Scope:** SQL migration: `scores` with `mode`, `puzzle_key`, `grid_size 4–7`, `time_ms`,
`move_sequence int[]`, unique `(player_id, mode, puzzle_key, grid_size, difficulty)`; rank index on
`(mode, puzzle_key, grid_size, difficulty, moves, time_ms, created_at)` where not hint/solver; RLS
public-read, writes via Edge Function only. **Out of scope:** any client code. **Files:** `supabase/`
migration SQL (new). **Acceptance:** tables/indexes/policies created; public can read, anon cannot
insert directly. **Verify:** MVG §LB-C1. **Depends on:** B6.

### C2 · Set the publishable anon key · TODO
**Goal:** replace `PASTE_YOUR_ANON_KEY_HERE` in `src/supabase.js` with the real **publishable** key.
**Scope:** key only (safe to expose; RLS protects data). **Out of scope:** service_role anywhere
client-side. **Acceptance:** `testConnection()` in console reads `scores`. **Verify:** MVG §LB-C2.
**Depends on:** C1. **Note:** the user pastes the key — agents must not invent or commit secrets.

## PR6 — Submit Edge Function · branch `feature/daily-submit-score-edge-function`

### C3 · Authoritative submit function · TODO
**Goal:** validate + score Daily submissions server-side.
**Scope:** Deno Edge Function: reject grid 3; recreate daily board from seed (shared/ported PRNG);
replay `move_sequence`; verify solved; compute moves/min-moves/score; enforce `time_ms ≥ max(300,
moves×120)`; upsert personal best; return score + rank. Holds `service_role`. **Out of scope:** UI.
**Files:** `supabase/functions/submit-score/`. **Acceptance:** valid runs upsert + return rank; invalid
(unsolved replay, impossible time, grid 3, hint/solver) rejected; client values never trusted. **Verify:**
MVG §LB-C3. **Depends on:** C2.

## PR7 — Submit modal + leaderboard UI · branch `feature/daily-leaderboard-ui`

### C4 · Opt-in submit modal · TODO
**Goal:** after a clean Daily win (4×4+, no hint/solver), offer to submit (nickname, optional country).
**Scope:** modal gated by eligibility; calls the Edge Function; remembers nickname locally; "Not now" is
first-class. **Files:** `index.html`, `styles.css`, `main.js`, new `src/leaderboard.js`. **Acceptance:**
Casual/3×3/hint/solver wins never show it; submit returns and displays rank. **Verify:** MVG §LB-C4.
**Depends on:** C3.

### C5 · Leaderboard panel (real data) · TODO
**Goal:** replace the skeleton with live Daily rankings for the current bracket.
**Scope:** fetch public rows sorted `moves ASC, time_ms ASC`; show rank/nickname/country/moves/time/
score; empty + 3×3 states. **Files:** `ui.js`, `styles.css`. **Acceptance:** correct order; bracket label
right; graceful empty + offline states. **Verify:** MVG §LB-C5. **Depends on:** C4.

---

# Epic D — Post-MVP (not scheduled)

Backlog, roughly prioritised: **D-share** spoiler-free result card · **D-streaks** daily streaks +
archive · **D-auth** Supabase Auth + Google OAuth (link anon→signed-in) · **D-country** country filter
via `CF-IPCountry` · **D-hardcore** premium no-hint tier · **D-pwa** manifest + service worker.
Promote to a real epic with sized tickets when picked up.
