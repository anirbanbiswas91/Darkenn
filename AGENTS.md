# AGENTS.md

Operating rules for AI coding agents (Codex, Claude Code, Cursor, etc.) working in this repo.
Read this first, every session. Humans: see [README.md](README.md). Deep references live in [docs/](docs/).

## What this is

Darkenn is a **calm Lights Out puzzle game**: tap a tile, it flips itself and its four
orthogonal neighbours, clear the board to win. It is a **static, vanilla ES-module web app** —
no framework, no bundler, no build step, no npm dependencies. It ships as plain `index.html` +
`styles.css` + `src/*.js` and deploys to Cloudflare.

## Run, deploy, verify

# Run (Clean static files; pure-module & release tests via Node)
python -m http.server 8000 --bind 127.0.0.1
# then open http://127.0.0.1:8000   (any static server works: npx serve . etc.)

# Deploy (Cloudflare Workers static assets; CI also auto-deploys on push to main)
npx wrangler deploy
```

There is no npm test script and no linter wired up. Focused pure-module and asset-contract checks use the
built-in `node --test tests/*.test.mjs prototypes/liquid-light/*.test.mjs` runner (including `releaseAssets.test.mjs`
and `releaseCacheParity.test.mjs` which enforce matching `?v=` tokens across HTML and published browser modules),
while browser behavior follows [docs/Manual_Verification_Guide.md](docs/Manual_Verification_Guide.md). Do not
invent `npm test` or `npm run build` commands; they do not exist.

## Hard rules

1. **No build tooling, no dependency tree, no framework.** Do not add React/Vue/Vite/webpack/Tailwind
   or a `package.json` dependency tree. The one narrow exception is the exact-version Supabase
   JavaScript v2 browser ESM import owned by `authSession.js`; keep it pinned and do not generalize
   that exception. If another change seems to need a build step or remote package, stop and ask.
2. **Bump the cache-bust token on every CSS/JS change.** Browsers and Cloudflare cache aggressively.
   - CSS: `index.html` → `styles.css?v=…`
   - Entry JS: `index.html` → `src/main.js?v=…`
   - A changed module imported with `?v=…` (e.g. `./onboarding.js?v=r12`, `./ui.js?v=share-r2`):
     bump that token in the importing file too.
   - Forgetting this ships stale assets and is the #1 source of "it works locally but not live."
3. **Never commit secrets.** `src/authConfig.js` contains the public Supabase project URL and a
   publishable-key placeholder. A Supabase publishable key is designed for browser use; Google
   client secrets and the `service_role` key must **never** appear in client code. `src/supabase.js`
   is obsolete scaffolding and must not be configured or imported. Never commit `.env*`.
4. **Branch, don't push to `main`.** Create `feature/…` or `fix/…`, commit, push, open a PR.
   Cloudflare deploys `main` automatically, so a bad merge is a live bug. `gh` CLI is **not installed** —
   give the user the PR compare URL to open manually.
   - Daily + Global Leaderboard exception: sprint branches start from and target
     `feature/daily-leaderboard-release-v2`. Only the final reviewed release PR targets `main`.
5. **Respect `prefers-reduced-motion`.** Every animation must have an `animation: none` (or skipped
   WAAPI) path under the existing `@media (prefers-reduced-motion: reduce)` block. The lesson/feedback
   must never depend on motion alone.
6. **Keep gameplay logic pure and DOM-free.** `board.js`, `solver.js`, `puzzleGenerator.js`,
   `storage.js`, `timer.js`, `state.js` are pure modules with no DOM access. Rendering lives in
   `ui.js`; onboarding owns its own DOM in `onboarding.js`. Don't leak `document` into the pure modules.

## Conventions

- **ES modules only**, native `import`/`export`, loaded via `<script type="module">`. No CommonJS.
- **2-space indent, double quotes, semicolons, trailing commas** in multiline literals (match
  surrounding code).
- Prefer **small pure functions**; isolate side effects (DOM, storage, audio) in their owning module.
- Storage keys are namespaced and versioned: `darkenn:…:v1` or `darkenn_…`. Don't rename existing keys
  without a migration note — it silently wipes players' local data.
- Comments explain **why**, not what. Match the calm, precise tone of the existing comments.
- Accessibility is a feature: keep `aria-label` / `aria-pressed` / `aria-live` on interactive and
  status nodes as the current code does.

## Git / commits

- Conventional, descriptive messages (`feat:`, `fix:`, or a clear imperative subject — match history).
- Commit/push only when the user asks. End commit messages with the project's Co-Authored-By trailer.
- One logical change per PR. Bump cache-bust tokens **in the same commit** as the asset change.

## When you change something, also

- Update [docs/Repo_Current_State.md](docs/Repo_Current_State.md) if you change what exists / what's wired.
- Add or update a manual check in [docs/Manual_Verification_Guide.md](docs/Manual_Verification_Guide.md).
- See [docs/Design_Update_Companion.md](docs/Design_Update_Companion.md) for which doc owns what.

## Module map (where things live)

| File | Responsibility |
|---|---|
| `index.html` | Markup, meta/OG tags, asset `?v=` cache-bust tokens, sound toggle, modals |
| `styles.css` | All styling + `@keyframes` (single stylesheet) |
| `src/main.js` | Entry point: wires state, input, render, lifecycle |
| `src/board.js` | Pure toggle rules, neighbours, solved check |
| `src/puzzleGenerator.js` | Solvable puzzle generation (apply random clicks to a solved board) |
| `src/solver.js` | GF(2) Gaussian-elimination solver → hints + minimum move count |
| `src/state.js` | Initial in-memory state shape |
| `src/timer.js` | DOM-free seconds timer + `formatTime` / `formatTimeMs` |
| `src/ui.js` | Board/stats/timer/modal/toast rendering, memoized stage picker + on-tap bounce |
| `src/onboarding.js` | First-run tutorial (owns its own DOM + tiny 3×3 state) |
| `src/ritualMenu.js` | Darkenn menu popover, About dialog, Global Leaderboard link & account summary |
| `src/sound.js` | All audio (paths, pooled playback, volumes, mute pref) |
| `src/inkTransition.js` | Win "ink bloom" transition |
| `src/authConfig.js` | Public Supabase Auth configuration and approved redirect origins |
| `src/authIntent.js` | Safe pre-OAuth Daily bracket intent; no board or eligibility state |
| `src/authSession.js` | Pinned Supabase client loading, PKCE session lifecycle, URL cleanup |
| `_headers` | Cloudflare Workers cache policy (revalidated HTML, immutable versioned JS/CSS) |
| `src/scoreSubmission.js`, `src/supabase.js` | **Dormant** leaderboard scaffolding — not called in the live game |

Full architecture: [docs/MVP_Technical_Design.md](docs/MVP_Technical_Design.md).
Roadmap & tickets: [docs/Tickets.md](docs/Tickets.md).
