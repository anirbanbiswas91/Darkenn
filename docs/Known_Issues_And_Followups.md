# Known Issues & Follow-ups

> Honest tech debt, drift, and "we should fix this" items found in the code. Each has enough context to
> act on cold. Close an item in the same PR that fixes it; open one whenever you knowingly leave debt.
> Status: `OPEN` · `PLANNED` (has a ticket) · `RESOLVED` · `WONTFIX`.

_Last reviewed: 2026-06-08._

## High — affects correctness or future work

### KI-1 · Leaderboard scaffolding reflects the OLD design · OPEN
`src/scoreSubmission.js` and the old Master Doc schema use `time_secs`, allow `grid_size 3`, key on
`(player_id, grid_size, difficulty)` with **no `mode`/`puzzle_key`**, and compute score **client-side**.
The current roadmap ([Full_Design_Document.md](Full_Design_Document.md)) is Daily-first: `time_ms`,
4×4+, `mode` + `puzzle_key`, server-computed score. **Risk:** an agent extends the old code and builds
the wrong leaderboard.
**Action:** decide rebuild-vs-delete (ticket **A2**). The Daily epic (PR5–PR7) rebuilds this layer; do
not extend the old code. Cross-ref: [Repo_Current_State.md](Repo_Current_State.md#-design-drift-to-know-about).

### KI-2 · Supabase anon key is a placeholder · OPEN
`src/supabase.js` has `SUPABASE_ANON_KEY = 'PASTE_YOUR_ANON_KEY_HERE'`. Any Supabase call fails until the
user pastes the real **publishable** key. **Action:** ticket **C2** (user supplies the key — agents must
not invent/commit one). Until then, leaderboard tickets that need the network are blocked.

### KI-3 · `usedSolver` referenced but not in state · OPEN
`main.js#handleScoreSubmission` reads `state.usedSolver`, but `state.js#createInitialState()` doesn't
define it. Harmless **only** because that code path is dormant; it would be `undefined` if ever run.
**Action:** ticket **A4** — add `usedSolver: false` to the initial state.

## Medium — hygiene / maintainability

### KI-4 · Manual cache-busting is error-prone · OPEN
Every CSS/JS change requires hand-bumping `?v=` tokens in `index.html` and in `?v=`-imported modules.
It's the most common way a change "works locally but not live," and it's easy to miss one of several
tokens. **Options (not yet chosen):** a tiny pre-deploy script that stamps a build hash, or a documented
checklist (current state: documented in [AGENTS.md](../AGENTS.md) rule 2). Keep it dependency-free if
automated. **Action:** revisit if it keeps biting; no ticket yet.

### KI-5 · `confetti.js` appears unused · OPEN
`src/confetti.js` exists but `main.js` doesn't import it; the win path uses `inkTransition.js`. Likely
dead code. **Action:** ticket **A3** — confirm and remove, or document why it's kept.

### KI-6 · No automated tests · OPEN (accepted for now)
Verification is entirely manual ([Manual_Verification_Guide.md](Manual_Verification_Guide.md)). The pure
modules (`board`, `solver`, `puzzleGenerator`, `storage`) are highly testable and would benefit from a
tiny **zero-dependency** test harness (e.g. a `tests/*.mjs` run by `node --test`) — but adding `node
--test` means a dev-time Node dependency, which conflicts with the "no deps" stance for the shipped app.
**Decision needed:** is dev-only tooling acceptable if it never ships? Until decided, this stays manual.
**WONTFIX-for-now** unless the user wants tests.

### KI-7 · Two leaderboard planning docs + an older Master Doc can disagree · OPEN
The *Daily Puzzle Roadmap* and *Global Leaderboard Revised* (in the external `Docs/` folder) supersede
the older *Game Dev Master Doc* (which still shows the casual `time_secs` schema and "Cloudflare Pages").
**Resolution rule:** [Full_Design_Document.md](Full_Design_Document.md) + [Tickets.md](Tickets.md) are
authoritative; the Master Doc is historical context only. Don't action the Master Doc's schema.

## Low — polish / nice-to-have

### KI-8 · Hosting terminology drift · OPEN
Some docs say Cloudflare **Pages**; the repo deploys via **Workers** static assets (`wrangler.jsonc`).
Code/`wrangler.jsonc` is current. Low impact; just don't be confused by older notes.

### KI-9 · `setStatusText` is a no-op · OPEN
`ui.js#setStatusText` intentionally does nothing (the status card was removed) but is still called from
`main.js` (e.g. "Already solved" / "No hint available"). Those messages currently go nowhere. **Action:**
either surface them (toast) or remove the dead calls — decide during a UI pass.

### KI-10 · Region latency for India audience · INFO
Supabase project is `eu-west-1` (Ireland); `ap-south-1` (Mumbai) would be lower-latency for the likely
audience. Changing region means recreating the project — only feasible **before** any real data exists,
i.e. before the leaderboard launches. Flag at C1 time.

## How to add an item

Append under the right severity with: an ID (`KI-n`), a one-line title, status, the concrete facts
(file:line where useful), the risk, and the action (link a ticket if one exists). Keep it skimmable.
