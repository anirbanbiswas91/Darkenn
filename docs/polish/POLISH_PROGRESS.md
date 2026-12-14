# Darkenn — Polish Sprint Progress Log

> **Branch:** `feature/product-polish-sprint` (from `main` at `e356002`)

---

## Baseline Metrics (Round 0 — `e356002`)

- **Automated Test Suite:** `node --test tests/*.test.mjs prototypes/liquid-light/*.test.mjs` — **264/264 passed** (`0` failed, `0` skipped)
- **Cold Local Asset Weight (`index.html` Full Light Casual):** `2,852,103 B` (`~2.85 MB` local assets before Google Fonts / external `esm.sh`):
  - `index.html`: `31,406 B`
  - `styles.css`: `111,302 B` (`4,443` lines)
  - `src/` (36 modules): `317,325 B`
  - `assets/theme-zen/art/sound-icon.png`: `724,616 B`
  - CSS WebP art (11 files): `1,667,454 B` (includes duplicate `94,678 B` `mist-bottom-left-o.webp` and `145,638 B` `paper-grain-overlay.webp` with baked Gemini sparkle watermark)
  - Orphaned deployed PNG: `stats-heading-icon.png` (`158,433 B`)
- **Viewports Audited for Baseline:** `320×568`, `360×800`, `390×844`, `412×915`, `667×375`, `844×390`, `768×1024`, `1024×768`, `853×480` (150% zoom), `1366×768`, `1440×900`, `1920×1080`, `2560×1440`
- **Known Baseline Defects Observed in Live Chromium:**
  - `1366×768` & `1440×900` vertical overflow clips Full Light board & Daily lobby behind fixed footer
  - `844×390` landscape & `853×480` zoom trigger desktop mode, clipping rows 3–7 & First Light behind fixed footer
  - `320×568` & `844×390` clip unscrollable `#win-modal` action buttons
  - `leaderboard.html` `(i)` scoring popover overlaps `<h1>Global Leaderboard</h1>` by `142.7px` across desktop widths; `<=360px` table clips `Par` & `Ranked time` off-screen
  - `.control-panel` (`315px`) vs `.info-panel` (`330px`) shifts desktop board `7.5px` left of center

---

## Completed Rounds

- **Round 0 (`done`)** — Seeded `docs/polish/` structure (`POLISH_MASTER_PLAN.md`, `POLISH_BACKLOG.md`, `POLISH_PROGRESS.md`, `QUALITY_SCORECARD.md`, `REGRESSION_CHECKLIST.md`), ignored local `docs/polish/screenshots/`, captured baseline measurements, and verified `264/264` tests pass on `feature/product-polish-sprint` (`e356002`).
- **Round 1 (`done`)** — Fixed `POL-001` (unconditional `resetInkTransition()` on Win Modal `Escape`), `POL-002` (blocked-storage guards in `sound.js` & `authSession.js` + 2 new unit tests), `POL-003` (deleted Gemini-watermarked `paper-grain-overlay.webp`, wired seamless `subtle-paper-grain.svg` without `mix-blend-mode: multiply`), `POL-004` (`--page` / border / `--font-heading` + `.panel-block h2.leaderboard-context` `"Hall of Calm"` serif heading), `POL-005` (mobile Hall of Calm symmetric `14px` padding & `1px` border at `390×844`), `POL-009` (retain Daily nickname on validation errors + isolate load errors to `#daily-retry-btn`), `POL-010` (preserve active Casual Full Light session & Daily state across First Light replay), and `POL-020` (`#auth-return-link` fallback on `auth-callback.html`). Verified `266/266` tests pass and Chromium checks green across desktop & `390×844`.
