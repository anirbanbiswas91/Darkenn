# Darkenn — Iterative Product Polish Master Plan

> Living tracking charter on integration branch `feature/product-polish-sprint` (branched off `main` at `e356002`).  
> Any fresh coding session can continue directly from this folder without needing earlier chat history.

## Branch & Delivery Rules

1. **Single comparison branch:** Every round (`Round 0` – `Round 14`) commits sequentially as a clean, logical commit on `feature/product-polish-sprint` so the entire polish sprint can be reviewed and compared against production `main` before merging.
2. **Cache busting (`AGENTS.md` Rule 2):** Whenever CSS/JS changes, bump `?v=…` tokens in the importing HTML/JS files in that exact same commit.
3. **Zero bundler / zero new deps / pure gameplay modules (`AGENTS.md` Rules 1 & 6):** Keep `board.js`, `solver.js`, `puzzleGenerator.js`, `foldGame.js`, `storage.js`, `timer.js`, `state.js` DOM-free (exceptions noted only if clean helper clamping in `timer.js` preserves pure behavior). Keep `src/supabase.js` & `src/scoreSubmission.js` quarantined per `tests/releaseHardening.test.mjs`.
4. **No out-of-scope rule changes:** Do NOT change puzzle rules, move/tap counting, `par`, scoring formulas, Daily replay verification, timing semantics, or existing `localStorage` keys (`darkenn:campaign:*:v1`, `darkenn:onboarding:v1`, `darkenn:sound:v1`, `darkenn:auth:v1`).

## Locked User Decisions

- **`POL-015` (Round 5 Mobile Leaderboard):** **Choice A** — combine `Taps` and `Par` (`Tap/Par`, e.g., `4/3`) on `<= 420px` viewports so all metrics fit inside a 6-column table with zero horizontal overflow or clipping.
- **`POL-060` (Round 10 Move Label):** **Choice B** — retain **`Moves`** across Casual campaigns (`Full Light` & `Half Light`), keeping **`Taps`** exclusively for Ranked Daily and Global Leaderboard.
- **`POL-078` – `POL-082` (Round 13 P4 Art Direction):** **All Approved**, with explicit directive for **`POL-082`** to show **`Hall of Calm`** in Casual mode too directly below the left Puzzle panel (hidden only during First Light onboarding), plus the quiet `"Global Leaderboard"` shortcut inside Ritual Menu.

## Round-by-Round Roadmap

| Round | Scope (`POL-###`) | Focus | Status |
|---|---|---|---|
| **Round 0** | Setup | `docs/polish/` charter, baseline tests & payload capture | Done |
| **Round 1** | `POL-001`–`005`, `009`, `010`, `020` | Critical P0 traps, storage crashes, watermark removal, broken CSS tokens | Done |
| **Round 2** | `POL-006`–`POL-008`, `POL-022`, `POL-033` | Desktop/landscape footer clipping, scrollable modals + scrim/trap, nickname/time bounds | Done |
| **Round 3** | `POL-016`, `017`, `019` | WCAG AA text & `:focus-visible` contrast + Daily dark-theme parity | Done |
| **Round 4** | `POL-013`, `018`, `021`, `059` | Keyboard arrows everywhere, focus retention, `aria-live` cleanup, semantic HTML | Done |
| **Round 5** | `POL-014`, `015`, `032`, `041`–`043`, `057`, `058` | Leaderboard `(i)` overlap & mobile table, optical alignment, tabular-nums, cross-page chrome | Done |
| **Round 6** | `POL-028`, `054`, `056`, `067`, `068` | Board halo scaling, 1.2px vector icon parity, tooltip placement, grid browser cue | Done |
| **Round 7** | `POL-011`, `012`, `023`, `039`, `055`, `063`, `076` | `aria-disabled` toast/tooltip triggers, unfold cue, window swipe capture, hint re-pulse | Done |
| **Round 8** | `POL-029`–`031`, `037`, `038`, `040`, `064`–`066` | Liquid Light handoffs, `.fold-flap` z-order/backface, cached SVG ink bloom, reduced motion | Done |
| **Round 9** | `POL-024`, `025`, `049`, `050`, `053`, `061`, `077` | First Light dark finale, audio pool/timing, Daily Practice lobby, Stage 60 & Share polish | Done |
| **Round 10** | `POL-060` | Microcopy & terminology consistency sweep | Done |
| **Round 11** | `POL-047`, `048`, `051`, `052` | Mobile >=44px hit targets, landscape threshold, touch hovers, mobile onboarding fit | Next |
| **Round 12** | `POL-026`, `027`, `034`–`036`, `044`–`046`, `074`, `075` | Asset weight trimming (`-2 MB+`), lazy solve, deduped ESM/fetches, cold CLS, `_headers` | Pending |
| **Round 13** | `POL-062`, `POL-069`–`073`, `POL-078`–`082` | Scenic WebP crop/cleanup, dead code/CSS pruning, cross-tab sync, Casual Hall of Calm & P4 polish | Pending |
| **Round 14** | Full QA | Full screenshot & browser regression, scorecard sign-off, doc sync | Pending |

## Fresh-Session Continuation Steps

1. Read `AGENTS.md`, `docs/Repo_Current_State.md`, `docs/polish/POLISH_MASTER_PLAN.md`, and `docs/polish/POLISH_PROGRESS.md`.
2. Ensure you are on branch `feature/product-polish-sprint`.
3. Check the next pending round in `POLISH_PROGRESS.md` and item specs in `POLISH_BACKLOG.md`.
4. Implement only that round's items, bump `?v=` cache-bust tokens cleanly, run `node --test tests/*.test.mjs prototypes/liquid-light/*.test.mjs` and `REGRESSION_CHECKLIST.md` browser checks, update `POLISH_PROGRESS.md` + `QUALITY_SCORECARD.md`, and commit cleanly.

- **Sprint Status:** `COMPLETE` *(Rounds 0–14 completed on `feature/product-polish-sprint`; `271/271` Node tests + `49/49` ESM parse + 10-viewport Chromium verification pass with `0` errors; final scorecard `9.2 / 10`)*
