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
- **Round 2 (`done`)** — Fixed `POL-006` (flex-column document-flow footer eliminating `position: fixed` overlaps, height-aware desktop `--board-width` across Full Light / Daily / Half Light, stacked responsive breakpoint expanded cleanly to `(max-width: 820px), (max-height: 540px)` with `72dvh` landscape board & aligned `.quick-actions`), `POL-007` (scrollable `.modal-overlay`/`.win-modal`, calm dark backdrop scrim on `#forfeit-modal`, `inert` background landmarks & `Tab`/`Shift+Tab` focus trap on both modals), `POL-008` (auto-expanding mobile `.daily-overlay` & removed `white-space: nowrap` on `.daily-profile-form p`), `POL-022` (single-line modal buttons across desktop & narrow mobile + `#win-modal-close` `44×44` button & backdrop dismissal), and `POL-033` (safe `min-width: 0` / `overflow-wrap: anywhere` in `#daily-submit-result`, negative-clamp & `H:MM:SS` support in `timer.js` + new unit test, unified `?v=polish-r2` imports). Verified `267/267` tests pass & live Chromium QA across `1366×768`, `1440×900`, `1920×1080`, `844×390`, `853×480`, `320×568`, `360×800`, and `520×800`.
- **Round 3 (`done`)** — Fixed `POL-016` (`>=3:1` WCAG AA `:focus-visible` indicators across dark boards/modals/`#leaderboard-name-input` (`--amber-soft`), inset pill outlines on `.lotus-mode-option`, and light paper controls (`--sage-dark`)), `POL-017` (`--muted` `#5e5b52`, `.primary-button` / `.toggle-slider` `#4c6047`, `.hint-used-label` `#a93737`/`#f2a29d`, `#win-modal` legible gold labels & `#campaign-win-note` `#d8e0c2`, `.leaderboard-preview-header` `--sage-dark`, Twitch button `#7f39db`, disabled ritual item `--muted` — all `>=4.85:1`–`12.9:1`), and `POL-019` (Daily dark-theme parity on `.actions-card`, `.lotus-mode-control`, `.daily-size-picker`, `.ritual-menu-*`, `.ghost-button`, charcoal/amber `#modal-share`, and visible Daily `.footer-ornament`). Verified `267/267` tests pass.
- **Round 4 (`done`)** — Fixed `POL-013` (removed `aria-live="polite"` from `#board`; preserved logical stack focus via `data-sheet-index` across Half Light fold/unfold rebuilds), `POL-021` (unified `wireBoardKeyboard` with Arrow/Home/End + single-Tab-stop roving `tabIndex` across all Full Light & Half Light `3×3`–`8×8` grids), `POL-018` (deterministic focus handoffs across `#daily-overlay`↔`#board`, First Light skip, `Forfeit` mode-switch, Ritual Menu ArrowUp/Down/Home/End + `<a>` support + non-modal focus restoration, and deferred Win Modal reveals while `#about-darkenn-modal` is open), and `POL-059` (top-of-body `<header class="page-header">` landmark, DOM ordering with `<h1>Darkenn</h1>` before all `<h2>`/`<h3>` while keeping desktop 3-column CSS Grid & mobile order identical, valid split `<dl>` stats lists, `<div role="group">` `.quick-actions`, `auth-callback` status `aria-live`, and accessible nickname form `<label>`/`novalidate`/`aria-invalid`). Verified `267/267` tests pass & live Chromium keyboard/semantics QA across desktop & `390×844`.
