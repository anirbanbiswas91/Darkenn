# Darkenn — Deduplicated Product Polish Backlog (`POL-001` – `POL-082`)

> **Companion to:** [POLISH_MASTER_PLAN.md](POLISH_MASTER_PLAN.md)  
> **Scope:** Read-only Plan Mode audit deliverable. All items obey the Strict Scope Guardrails (no rule, solver, scoring, timing-semantics, database, or dependency changes). Tracks implementation disposition (`PENDING | IN PROGRESS | DONE | DEFERRED | REJECTED`) across rounds on `feature/product-polish-sprint`.

## Scoring Formula & Classification

```text
Priority Score = (0.35 * Impact + 0.25 * Frequency + 0.20 * Craftsmanship + 0.20 * Confidence)
                 / (0.60 * Effort + 0.40 * Risk)
```

Each score factor uses a `1–5` integer scale (`Impact`, `Frequency`, `Craftsmanship`, `Confidence`, `Effort`, `Risk`):
- **`[Objective Defect]`**: Verifiable bug, broken CSS variable, contrast/WCAG failure, clipping, crash, or dead feedback.
- **`[UX Judgement]`**: Friction, cognitive-load, discoverability, animation, microcopy, or polish improvement grounded in observed code/layout behavior.
- **`[Subjective Aesthetic]`**: Optional art-direction preference where existing aesthetics already work but an intentional refinement improves cohesion.

**Summary Counts:** `82` total items — **P0:** `10` | **P1:** `26` | **P2:** `32` | **P3:** `9` | **P4:** `5`

---

## Quick Index by Priority Tier

| Tier | IDs | Count | Focus |
|---|---|---:|---|
| **P0** | `POL-001` – `POL-010` | 10 | Release blockers: Escape ink trap, storage startup crashes, watermarked overlay, broken CSS tokens/specificity, viewport/modal clipping, nickname wipe, onboarding reset wipe |
| **P1** | `POL-011` – `POL-036` | 26 | High-impact WCAG contrast & focus rings, Daily dark-mode gaps, focus management, disabled toast/tooltip blocks, board `aria-live` chatter, fold z-index/backface, Liquid Light wave snaps, heavy SVG/image bloat, CLS |
| **P2** | `POL-037` – `POL-068` | 32 | Micro-interactions, modal/flap exit transitions, swipe physics, tabular numbers, render/timer optimization, touch targets & landscape responsiveness, iconography unification, microcopy & cross-tab resilience |
| **P3** | `POL-069` – `POL-077` | 9 | Asset cropping/checkerboard cleanup, SVG grain replacement, dead file/CSS pruning, modulepreload & HTTP caching headers, keyboard press parity |
| **P4** | `POL-078` – `POL-082` | 5 | Approved art-direction upgrades (centered desktop header, nocturnal Daily footer, calm auth buttons, leaderboard table styling, Casual Hall of Calm + Ritual Menu shortcut) |

---

## P0 — Broken Experiences & Significant Defects

### `POL-001` — Escape close on Win Modal traps Casual Full Light and Daily players behind opaque ink overlay
- **Status:** `DONE` *(Round 1)*
- **Category:** Reliability / Navigation | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 06, PASS 08, PASS 12, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `5 / 4 / 4 / 5` ÷ `1 / 1` → **Priority Score: `4.55`**
- **Screen / Component:** `#win-modal`, `#ink-overlay`, `#ink-overlay-fast` (Casual Full Light & Daily)
- **Current Behaviour:** `wireModalButtons()` calls `resetInkTransition()` in `onClose` only `if (state.gameMode === "fold")`.
- **Observed Problem:** Pressing `Escape` while `#win-modal` is open in Casual Full Light or Daily hides the modal (`z-index: 35`) while leaving `#ink-overlay` / `#ink-overlay-fast` (`z-index: 30`) opaque over the entire viewport, making all controls visually obscured and trapping the player.
- **Evidence:** `src/main.js:959-963` (`onClose` skips `resetInkTransition()` for `"casual"` and `"daily"`); `src/inkTransition.js:121-151`.
- **Proposed Improvement:** Always invoke `resetInkTransition()` inside `onClose` regardless of `state.gameMode`.
- **Why It Improves Experience:** Restores predictable, trap-free Escape dismissal in every mode so players can inspect their solved board cleanly.
- **Relevant Source Files:** `src/main.js`, `index.html` (cache token)
- **Exact Implementation Approach:** In `wireModalButtons()` (`src/main.js:960-963`), remove the `if (state.gameMode === "fold")` guard so `resetInkTransition()` runs unconditionally on `onClose`.
- **Expected Outcome:** Dismissing `#win-modal` via Escape cleanly clears ink layers across Casual Full Light, Half Light, and Daily.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Pressing `Escape` on `#win-modal` in Casual Full Light, Half Light, and Daily clears both ink overlays and `body.is-solving-transition`, returning focus cleanly.
- **Verification Method:** Unit/browser test: solve a Casual 3×3 board and a Daily Practice board, press `Escape` on Win Modal, confirm `#ink-overlay` is `hidden`/opacity `0` and board is interactive.

### `POL-002` — Guard `localStorage` in `sound.js` and `sessionStorage` default parameter in `authSession.js` against storage crashes
- **Status:** `DONE` *(Round 1)*
- **Category:** Reliability / Error Handling | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 12, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `5 / 2 / 4 / 5` ÷ `1 / 1` → **Priority Score: `4.05`**
- **Screen / Component:** Global boot (`init()`), Sound toggle, Auth session initialization
- **Current Behaviour:** `src/sound.js:32, 36` calls bare `localStorage.getItem`/`setItem`; `src/authSession.js:103` evaluates `intentStorage = globalThis.sessionStorage` in parameter defaults.
- **Observed Problem:** When browser storage is blocked (`SecurityError` / strict iframe / cookie-block profiles), `wireSoundToggle()` throws synchronously inside `init()` before `onboarding.start()`, `renderGame()`, or `initializeAuth()` execute, crashing the entire page; `sessionStorage` access at `createAuthSession()` construction similarly throws unguarded.
- **Evidence:** `src/sound.js:30-37, 46-47`; `src/main.js:78, 1241`; `src/authSession.js:103`.
- **Proposed Improvement:** Wrap `localStorage` and `sessionStorage` resolution/read/write inside `try/catch` helpers with an in-memory boolean fallback for sound preference.
- **Why It Improves Experience:** Guarantees Darkenn remains 100% playable in strict privacy browsers and embedded contexts matching the other persistence modules.
- **Relevant Source Files:** `src/sound.js`, `src/authSession.js`, `src/main.js` (token bump)
- **Exact Implementation Approach:** Track in-memory `soundEnabled = true` in `sound.js`, hydrate/write inside `try { ... } catch {}`; resolve `sessionStorage` via `getSessionStorage()` try/catch helper inside `authSession.js`.
- **Expected Outcome:** Zero uncaught exceptions on boot or audio toggles when storage APIs throw.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Overriding `localStorage` and `sessionStorage` getters to throw `SecurityError` allows full boot, gameplay, and sound mute toggle in memory for the session.
- **Verification Method:** Node unit test mocking throwing `localStorage`/`sessionStorage` + browser private-storage verification.

### `POL-003` — Replace Gemini-watermarked `paper-grain-overlay.webp` with seamless subtle SVG paper grain
- **Status:** `DONE` *(Round 1)*
- **Category:** Visual Craft / Asset Hygiene | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 01, PASS 02, PASS 04, PASS 11
- **Scores (`I/F/C/Conf / E/R`):** `4 / 5 / 5 / 5` ÷ `1 / 1` → **Priority Score: `4.65`**
- **Screen / Component:** Global page texture (`body::after` on `index.html`, `leaderboard.html`, `auth-callback.html`)
- **Current Behaviour:** `body::after` tiles `assets/theme-zen/art/paper-grain-overlay.webp` (`1024×1024`, `145.6 KB`) every `512px` with `mix-blend-mode: multiply`.
- **Observed Problem:** Image inspection found an opaque Gemini 4-point sparkle watermark `[247, 246, 240, 255]` at `(966, 955)` and non-seamless blotches (`vis_bbox: 0, 156, 1024, 1010`), repeating faint watermark marks across the canvas while forcing full-screen `mix-blend-mode: multiply` compositing.
- **Evidence:** `styles.css:52, 94-105`; binary pixel audit of `assets/theme-zen/art/paper-grain-overlay.webp`; unused `assets/theme-zen/subtle-paper-grain.svg` (`955 B`).
- **Proposed Improvement:** Replace `paper-grain-overlay.webp` with an alpha-transparent tileable `subtle-paper-grain.svg` without `mix-blend-mode: multiply`, and remove `paper-grain-overlay.webp` from `.assetsignore` and repo.
- **Why It Improves Experience:** Eliminates an unprofessional watermark/seaming artifact, preserves serene tactile paper warmth, and cuts 145 KB + blend-mode compositing overhead.
- **Relevant Source Files:** `styles.css`, `assets/theme-zen/subtle-paper-grain.svg`, `.assetsignore`, `index.html`/`leaderboard.html` (CSS `?v=` token)
- **Exact Implementation Approach:** Tune `subtle-paper-grain.svg` (`feTurbulence` monochrome fine paper grain with low alpha ~`0.04`), reference via `--art-paper-grain: url("./assets/theme-zen/subtle-paper-grain.svg")`, drop `mix-blend-mode: multiply`, and delete `paper-grain-overlay.webp`.
- **Expected Outcome:** Subtle, seamless washi grain across all three HTML pages with zero repeating seams or corner star marks.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** No watermark/seam artifacts visible at increased contrast; `tests/releaseAssets.test.mjs` passes; `0` failed image loads.
- **Verification Method:** Visual inspection of full-page crop at `1440×900` & `2560×1440` + `node --test tests/releaseAssets.test.mjs`.

### `POL-004` — Fix undefined CSS tokens (`--paper`, `--border`, `--font-serif`) & `.leaderboard-context` specificity collision
- **Status:** `DONE` *(Round 1)*
- **Category:** Visual System / CSS | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 02, PASS 03, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 5 / 5` ÷ `1 / 1` → **Priority Score: `4.15`**
- **Screen / Component:** `auth-callback.html` card; `#win`/Daily `"Hall of Calm"` `.leaderboard-context` heading
- **Current Behaviour:** `.auth-callback-page` uses `var(--paper)`, `.auth-callback-card` uses `var(--border)`, and `.leaderboard-context` uses `var(--font-serif)` while losing selector specificity `(0,1,0)` to `.panel-block h2` `(0,1,1)`.
- **Observed Problem:** `auth-callback.html` drops background cream color and card border to white/unbordered; `"Hall of Calm"` loses `Cormorant Garamond` `2rem–2.45rem` sage serif styling and collapses to `0.86rem` uppercase Inter.
- **Evidence:** `styles.css:29-33, 399-410, 474-489, 4394, 4401`; `index.html:111`; `auth-callback.html:9-14`.
- **Proposed Improvement:** Fix `--paper` -> `var(--page)`, `--border` -> `rgba(168, 157, 138, 0.42)` (or `var(--line-strong)`), `--font-serif` -> `var(--font-heading)`, and decide cleanly whether `"Hall of Calm"` renders as an intentional centered serif display header (`.panel-block h2.leaderboard-context`) matching its CSS author intent (check overlap with `POL-032` right-column symmetry).
- **Why It Improves Experience:** Restores cohesive washi branding across OAuth popups and fixes broken heading typography in Daily Mode.
- **Relevant Source Files:** `styles.css`, `index.html`, `leaderboard.html`, `auth-callback.html` (CSS `?v=` token)
- **Exact Implementation Approach:** Update `styles.css:482, 4394, 4401` and qualify `.panel-block h2.leaderboard-context` (keeping compact `font-size: clamp(1.45rem, 2.2vw, 1.75rem)` if needed so card proportions fit above `768px` fold).
- **Expected Outcome:** `getComputedStyle` on `.auth-callback-card` shows cream card + border; `.leaderboard-context` renders in `Cormorant Garamond`.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Coordinate sizing with `POL-006`
- **Acceptance Criteria:** Zero unresolved CSS variables across `styles.css`; computed `fontFamily` on `.leaderboard-context` starts with `"Cormorant Garamond"`.
- **Verification Method:** Style audit grep + browser computed-style verification on Daily Mode and `/auth-callback.html`.

### `POL-005` — Fix mobile `.panel-block:last-child` specificity collision removing Hall of Calm bottom padding & border
- **Status:** `DONE` *(Round 1)*
- **Category:** Mobile Visual / CSS | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 02, PASS 10, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.95`**
- **Screen / Component:** Mobile Hall of Calm card (`<= 820px`)
- **Current Behaviour:** `.panel-block:last-child` (`(0,2,0)`, `styles.css:367-370`) overrides `.panel-block--leaderboard` (`(0,1,0)`, `styles.css:2560-2583`).
- **Observed Problem:** On phones and tablets in Daily Mode, `"Global Leaderboard"` touches the bottom edge of the Hall of Calm card with `padding-bottom: 0` and `border-bottom: 0`.
- **Evidence:** `styles.css:367-370, 2559-2589`; `index.html:110`.
- **Proposed Improvement:** Scope `.panel-block:last-child` bottom reset to `@media (min-width: 821px)`, or qualify the mobile card rule as `.panel-block.panel-block--leaderboard`.
- **Why It Improves Experience:** Gives the mobile Hall of Calm card symmetric card padding and crisp perimeter framing identical to Stats and Puzzle Setup cards.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Wrap `.panel-block:last-child { padding-bottom: 0; border-bottom: 0; }` inside `@media (min-width: 821px)` (and ensure `border-bottom: 1px solid ...` applies cleanly on mobile).
- **Expected Outcome:** Equal top/bottom padding (`clamp(18px, 5vw, 24px)`) and full 4-sided card border on mobile Hall of Calm.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** At `320×568` and `390×844` Daily Mode, Hall of Calm bottom padding >= `18px` and bottom border is crisp.
- **Verification Method:** Browser bounding-box + screenshot check at `390×844`.

### `POL-006` — Eliminate fixed-footer occlusion & desktop/landscape board clipping (`1366×768`, `1440×900`, `1024×768`, `844×390`, `853×480`)
- **Status:** `DONE` *(Round 2)*
- **Category:** Responsive Layout / Gameplay | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 2`
- **Relevant Passing Audits:** PASS 01, PASS 02, PASS 05, PASS 10, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `5 / 4 / 5 / 5` ÷ `3 / 2` = `4.75 / 2.60` → **Priority Score: `1.83`**
- **Screen / Component:** `.game-layout`, `.board-zone`, `.footer-band`, `#daily-size-picker`
- **Current Behaviour:** Above `820px`, desktop 3-column layout forces a fixed `41px` `.footer-band` (`bottom: 0`) regardless of viewport height; Half Light shrinks `--board-width` under `max-height: 960px` while Full Light, Daily Lobby, and First Light do not; landscape phones (`844×390`) & `150%` zoom (`853×480`) hit `>820px` desktop mode.
- **Observed Problem:** Live browser measurements confirmed: at `1366×768`, Full Light `3×3`/`7×7` clips `~76px` behind the footer and Daily Lobby clips `~126px` behind the footer; at `1440×900`, Daily Lobby clips behind footer; at `844×390`, 7×7 rows 3–7 & First Light CTA are cut off by the fixed footer and `.quick-actions` vanishes.
- **Evidence:** Live browser captures across `1366×768`, `1440×900`, `1024×768`, `844×390`, `853×480`; `styles.css:332-337, 1753-1758, 2010-2032, 2520+`.
- **Proposed Improvement:** (a) Unfix `.footer-band` when viewport height is tight (use document-flow sticky bottom flex/grid footer `margin-top: auto` on `.app-shell` + footer wrapper so it NEVER floats over puzzle boards); (b) apply consistent height-aware `--board-width` across Full Light, Daily, and Half Light at `(min-width: 821px) and (max-height: 920px)`; (c) gate 3-column desktop layout on `(min-width: 821px) and (min-height: 540px)` so landscape phones use an ergonomic scrollable mobile/compact layout.
- **Why It Improves Experience:** Makes laptops (`768p`/`900p`), tablets, zoomed browsers, and landscape phones completely playable with zero obscured tiles or cut-off lobbies.
- **Relevant Source Files:** `styles.css`, `index.html` (if grid wrapper adjusted cleanly)
- **Exact Implementation Approach:** Change `body` layout to CSS `display: flex; flex-direction: column; min-height: 100dvh;` with `.footer-band` at flow bottom (`margin-top: auto`, static/relative instead of `position: fixed`); apply height-constrained `--board-width` uniformly across `.board-zone` rather than only `:has(#board[data-fold-layout])`; trigger stacked responsive layout at `(max-width: 820px), (max-height: 540px)`.
- **Expected Outcome:** Zero board or overlay overlap with `.footer-band` at any resolution; 100% visible board + controls at `1366×768` and `1440×900`.
- **Estimated Effort:** `3` | **Regression Risk:** `2` | **Dependencies:** Aligns well with `POL-036` (`#daily-size-picker` jump)
- **Acceptance Criteria:** Above-the-fold fit without footer overlap on `1366×768`, `1440×900`, `1920×1080`, `2560×1440`, and zero clipped tiles in `844×390` landscape.
- **Verification Method:** Live browser bounding-box checks across all 13 desktop/mobile/landscape viewports.

### `POL-007` — Make `#win-modal` and `#forfeit-modal` vertically scrollable, and add scrim + `Tab` focus trap + `inert` on `#forfeit-modal`
- **Status:** `DONE` *(Round 2)*
- **Category:** Accessibility / Responsive Modal | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 2`
- **Relevant Passing Audits:** PASS 02, PASS 10, PASS 12, PASS 13, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `5 / 3 / 4 / 5` ÷ `2 / 1` = `4.30 / 1.60` → **Priority Score: `2.69`**
- **Screen / Component:** `#win-modal`, `#forfeit-modal`
- **Current Behaviour:** `.modal-overlay` / `.win-modal` has no `max-height` or `overflow-y: auto`, and `.forfeit-modal` lacks a backdrop scrim, background `inert`, and `Tab` focus trap.
- **Observed Problem:** Live mobile tests confirmed `#win-modal` clips action buttons at `320×568` (`577.8px > 568px`) and completely cuts off `Time` and buttons at `844×390` (`570px > 390px`) with wheel scroll blocked. `#forfeit-modal` floats with zero dimmed backdrop over bright parchment controls and allows `Tab` into background elements.
- **Evidence:** Live browser `320×568` & `844×390` modal measurements; `styles.css:2121-2157, 2428-2448`; `src/ui.js:752-834`.
- **Proposed Improvement:** Add `overflow-y: auto` on `.modal-overlay` and `max-height: calc(100dvh - 32px); overflow-y: auto; overscroll-behavior: contain;` on `.win-modal`; add translucent scrim (`rgba(16, 20, 20, 0.72)`) on `#forfeit-modal`; trap `Tab` and apply `inert` + focus restoration cleanly.
- **Why It Improves Experience:** Prevents impossible-to-dismiss modals on short screens/200% zoom and enforces clean dialog isolation for Forfeit confirmation.
- **Relevant Source Files:** `styles.css`, `src/ui.js`, `index.html`
- **Exact Implementation Approach:** Add scroll rules in CSS; factor a small `createDialogFocusController()` helper in `src/ui.js` managing `inert` on background landmarks (`main`, `.footer-band`, `.corner-tools`), `Tab` cycling over visible focusables, and prior-focus restoration.
- **Expected Outcome:** Action buttons always reachable on `320×568`, `844×390`, and zoomed viewports; clean dimmed scrim and trapped focus on Forfeit modal.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-018`
- **Acceptance Criteria:** Keyboard `Tab` cycles inside `#forfeit-modal` & `#win-modal`; `#win-modal` scrolls smoothly on `844×390` & `320×568` so `Share` and `Next Stage` are reachable.
- **Verification Method:** Browser verification at `320×568`, `844×390`, and desktop with Daily `#daily-submit-panel` active + Tab traversal test.

### `POL-008` — Fix `.daily-overlay` `aspect-ratio: 1` vertical clipping and `.daily-profile-form p` `white-space: nowrap` overflow
- **Status:** `DONE` *(Round 2)*
- **Category:** Mobile Layout / Forms | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 2`
- **Relevant Passing Audits:** PASS 02, PASS 03, PASS 10, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.95`**
- **Screen / Component:** Daily Challenge overlay (`#daily-overlay`, `#daily-profile-form`)
- **Current Behaviour:** `.daily-overlay` locks `aspect-ratio: 1` (`276px–318px` on `320–360px` phones) with centered flex content, and `.daily-profile-form p` sets `white-space: nowrap` at all widths `> 480px`.
- **Observed Problem:** Signed-out auth buttons + copy (`~343px+`) and profile registration errors clip inside small squares on `320–390px` phones/text-zoom, while error messages longer than `280px` overflow horizontally on `>480px` viewports.
- **Evidence:** `styles.css:4098-4122, 4195-4201, 4322-4334, 4421-4443`.
- **Proposed Improvement:** Use `min-height: 100%; aspect-ratio: auto;` (paired with `.board-frame` sizing or `min-height: min(100%, ...)` + `overflow-y: auto` guard) on `.daily-overlay` and remove `white-space: nowrap` from `.daily-profile-form p`.
- **Why It Improves Experience:** Ensures signed-out login buttons and inline nickname validation errors never clip regardless of viewport or localization/font scale.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** On `.daily-overlay`, replace rigid `aspect-ratio: 1` height lock with `min-height: var(--board-width, 100%); aspect-ratio: 1; height: auto;` plus compact mobile spacing (`padding: clamp(18px, 4vw, 36px)`) and drop `white-space: nowrap` in `.daily-profile-form p` (`text-wrap: balance;`).
- **Expected Outcome:** Auth lobby & profile error strings wrap cleanly without horizontal or vertical clipping at `320px`, `360px`, `481px`, and 200% zoom.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Rendered `#daily-overlay` with Google+Twitch buttons and long `#daily-profile-error` shows `0px` clipping and `0px` horizontal overflow across `320px–1440px`.
- **Verification Method:** Browser test injecting signed-out auth state & profile validation error at `320×568` and `600×800`.

### `POL-009` — Stop wiping user's typed Daily nickname on validation error and separate profile-fetch error UI from nickname form
- **Status:** `DONE` *(Round 1)*
- **Category:** Daily Auth / Form UX | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 06, PASS 09, PASS 12, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `5 / 2 / 4 / 5` ÷ `1 / 1` → **Priority Score: `4.05`**
- **Screen / Component:** Daily Challenge `#daily-profile-form` & `#daily-overlay-auth`
- **Current Behaviour:** When submitting via button click, focus leaves `#leaderboard-name-input`; on error (`profileStatus = "error"`, `profileNickname = null`), `renderDailyResult()` resets `input.value = state.profileNickname ?? ""` (wiping the input!). Moreover, `loadOwnProfile` transient errors (`profileStatus === "error"`) match `profilePending` and falsely display the nickname creation form.
- **Observed Problem:** Returning players hit by a flaky network see `"Choose a leaderboard name"`; new players making a typo lose their input every time they click `"Save leaderboard name"`.
- **Evidence:** `src/ui.js:213-218, 255-282`; `src/main.js:244-274`; `src/playerProfile.js:48-54`.
- **Proposed Improvement:** Preserve typed input across validation errors (`renderDailyResult` only initializes input when transitioning into nickname setup or when `state.profileNickname` changed from `""`); distinguish `profileFetchFailed` from nickname-validation error so fetch errors display in `#daily-overlay-auth` with `"Try Again"`. Disable form fields while `profileStatus === "saving"`.
- **Why It Improves Experience:** Eliminates one of the most frustrating onboarding failures in Daily Challenge auth setup.
- **Relevant Source Files:** `src/ui.js`, `src/main.js`, `src/state.js`
- **Exact Implementation Approach:** Track `profileMode: "load-error" | "required" | "saving" | "validation-error" | "ready"` (or explicit boolean `profileLoadFailed` in `state.js`), clear `#leaderboard-name-input` only when `state.authUserId` changes, and toggle `disabled` on input/submit when `state.profileStatus === "saving"`.
- **Expected Outcome:** Invalid nickname submissions retain user input beside the inline error; profile fetch errors offer retry without misleading nickname prompts.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Typing `"abc!"` and clicking submit keeps `"abc!"` visible with error text; mocking profile fetch failure displays Retry instead of nickname form.
- **Verification Method:** Unit test (`node --test tests/playerProfile.test.mjs`) + simulated DOM submission test.

### `POL-010` — Preserve active Casual Full Light & Daily solved state across First Light tutorial replay
- **Status:** `DONE` *(Round 1)*
- **Category:** Gameplay Flow / State Integrity | **Type:** `[Objective Defect]` | **Tier:** `P0` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 09, PASS 12, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `4 / 2 / 4 / 5` ÷ `2 / 1` = `3.70 / 1.60` → **Priority Score: `2.31`**
- **Screen / Component:** Ritual Menu -> `"First Light Tutorial"` (`replayFirstLight`, `exitOnboarding`)
- **Current Behaviour:** Replaying First Light pauses Half Light (`"fold"`) cleanly, but calls `resetLifecycle()` + `startNewPuzzle()` for `"casual"` and leaves `"daily"` coerced inconsistently (`startNewPuzzle` no-ops on exit, leaving `state.moves = 0` over solved `dailyStatus = "solved"`, and desktop shell keeps Daily `"Taps"` labels).
- **Observed Problem:** Players mid-solve in Casual Full Light lose their board and timer without warning when opening Tutorial, and Daily post-solve players who review the tutorial get an inconsistent board state on exit.
- **Evidence:** `src/main.js:476-481, 1041-1063`.
- **Proposed Improvement:** Mirror Half Light's snapshot/pause pattern for Casual Full Light (pause `gameTimer` on `replayFirstLight()`, resume on `exitOnboarding()` using `retainCasualSession`), temporarily treat shell as Casual during onboarding, and disable/hide replay while a ranked Daily is running (`isRitualMenuLocked()` already handles running, handle solved cleanly by returning to Daily cover overlay).
- **Why It Improves Experience:** Makes replaying the tutorial risk-free from anywhere without wiping player progress.
- **Relevant Source Files:** `src/main.js`, `src/onboarding.js`
- **Exact Implementation Approach:** In `replayFirstLight()`, snapshot Casual board/moves/elapsedMs (just like `retainCasualSession`) + pause `gameTimer`, restore in `exitOnboarding()` for Casual instead of `startNewPuzzle()`, restore Daily overlay on exit if `gameMode === "daily"`, and guard `replayFirstLight()` if onboarding is already active in intro/tutorial.
- **Expected Outcome:** Playing 5 moves on Casual Full Light -> menu -> First Light Tutorial -> Skip returns cleanly to the exact 5-move board and paused timer.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Active Casual Full Light moves/board/timer survive replay -> Skip; exiting onboarding in solved Daily shows Daily lobby cover cleanly with intact solved state.
- **Verification Method:** Browser scenario + state check in `src/main.js`.

---

## P1 — High-Impact, Low-Risk Accessibility, Visual & Functional Polish

### `POL-011` — Switch Daily locked Reset/Hint and unavailable `.fold-button` from native `disabled` to `aria-disabled="true"` so tooltips & explanatory toasts actually fire
- **Status:** `DONE` *(Round 7)*
- **Category:** Interaction Feedback / Accessibility | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 06, PASS 09, PASS 13, PASS 14, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `5 / 4 / 4 / 5` ÷ `2 / 1` = `4.55 / 1.60` → **Priority Score: `2.84`**
- **Screen / Component:** Daily `Reset` / `Hint` buttons, Half Light `.fold-button` controls (`#fold-actions`)
- **Current Behaviour:** `ui.js:154, 170` sets native `btn.disabled = true` (and `styles.css:1745` sets `pointer-events: none`), turning `main.js`'s click toasts (`"Reset is disabled during Daily Challenge"`) into dead code. Similarly, `ui.js:453` sets `button.disabled = true` on folded-opposite `.fold-button`, preventing pointer hover & Tab focus from revealing `"Unfold left first"`.
- **Observed Problem:** Players see greyed-out buttons and click them expecting feedback (explicitly intended by `styles.css:4076` comment!) — nothing happens.
- **Evidence:** `src/ui.js:152-181, 401-469`; `src/main.js:812-825, 841-845`; `styles.css:1745-1751, 4075-4083`.
- **Proposed Improvement:** Use `aria-disabled="true"` + `.daily-control-locked` / `.is-disabled` styling instead of native `disabled` on Daily Reset/Hint and inactive fold flaps, allowing click to trigger the toast/tooltip explanation while keeping non-mutation early returns in click handlers.
- **Why It Improves Experience:** Immediately answers "why won't this click work?" for both mouse/touch players and screen-reader/keyboard users.
- **Relevant Source Files:** `src/ui.js`, `src/main.js`, `styles.css`
- **Exact Implementation Approach:** Remove `btn.disabled = ...` for `locked` Daily Reset/Hint (relying on existing `isDailyRunning()` / `state.gameMode === "daily"` checks in `handleDailyAction`/`showHint`); for `.fold-button`, replace `button.disabled = ...` with `aria-disabled="true"` + guard `button.getAttribute("aria-disabled") !== "true"` in `wireFoldControls()`, plus show `#fold-tooltip` on click of disabled fold flap even on touch!
- **Expected Outcome:** Clicking Reset/Hint in Daily displays its calm explanatory toast; hovering/focusing/tapping disabled `Right` fold button when `Left` is folded displays `"Unfold left first"`.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Coordinate touch tooltip dismiss with `POL-055`
- **Acceptance Criteria:** Keyboard Tab reaches disabled fold/Reset/Hint buttons, announces description, and activation shows explanation toast/tooltip without mutating game state.
- **Verification Method:** Browser click + Tab keyboard check in Daily running & Half Light folded modes.

### `POL-012` — Route `setStatusText` through toast/SR live region and announce Full Light hints
- **Status:** `DONE` *(Round 7)*
- **Category:** Feedback / Accessibility | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 06, PASS 09, PASS 13, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.95`**
- **Screen / Component:** Casual `Hint` button & `setStatusText` (`KI-11`)
- **Current Behaviour:** `setStatusText` in `src/ui.js:712` is a no-op (`{}`); `hintButtons` stay enabled after Full Light solve (`ui.js:170`); and Casual Full Light `Hint` gives zero screen-reader coordinates or scroll-into-view (`main.js:857-862`).
- **Observed Problem:** Clicking Hint on a solved Full Light board is dead (`setStatusText("Already solved")` drops on the floor); blind users requesting Hint in Casual Full Light hear nothing.
- **Evidence:** `src/ui.js:170, 494-505, 711-712`; `src/main.js:847-862`; `docs/Known_Issues_And_Followups.md:116`.
- **Proposed Improvement:** Route `setStatusText` calls to `showToast` (or a subtle status announcement) and disable `hintButtons` when `state.solved` is true in Casual Full Light; announce Full Light hints (`"Tap row Y, column X."`) via `#fold-status` / dedicated status node + call `revealHint()` for off-screen mobile viewports.
- **Why It Improves Experience:** Closes known debt `KI-11` cleanly and gives Full Light screen-reader parity with Half Light hints.
- **Relevant Source Files:** `src/ui.js`, `src/main.js`, `index.html`
- **Exact Implementation Approach:** Delete `setStatusText` no-op (use `showToast`), add `!state.solved` disable check (`ui.js:170`), move `#board-status` live region out of `.fold-actions[hidden]` so both modes share it, and add `aria-describedby="board-status"` on hinted cells.
- **Expected Outcome:** Hints on solved Full Light cannot mislead or silent-fail; Full Light hints announce coordinate and scroll board into view on compact viewports.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Solved Casual Full Light sets Hint `disabled`; active Casual hint populates live region `"Tap row X, column Y."`.
- **Verification Method:** Browser check + DOM assertion on `state.solved` and live region text.

### `POL-013` — Remove `aria-live="polite"` from `#board` button grid and preserve focus target across Half Light fold rebuilds
- **Status:** `DONE` *(Round 4)*
- **Category:** Accessibility / Keyboard | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 4`
- **Relevant Passing Audits:** PASS 06, PASS 12, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `4 / 4 / 4 / 5` ÷ `2 / 1` = `4.20 / 1.60` → **Priority Score: `2.63`**
- **Screen / Component:** `#board` grid container (`index.html:220`, `src/ui.js:583, 613`)
- **Current Behaviour:** `#board` declares `aria-live="polite"`; on every fold/unfold, `renderBoard` calls `replaceChildren()` on `#board` and unconditionally moves focus to `cellNodes[0]` (`ui.js:613`).
- **Observed Problem:** Screen readers queue noisy announcements of all 16–64 buttons on fold rebuilds and adjacent cell labels on every tap; keyboard players folding from inside the board jump unexpectedly back to row 1 col 1.
- **Evidence:** `index.html:220`; `src/ui.js:583-613`.
- **Proposed Improvement:** Remove `aria-live="polite"` from `#board` (rely on `#toast-announcement` / `#board-status`); when rebuilding inside a fold transition while board held focus, capture the focused `engineIndex` and restore focus to `layout.toVisible(engineIndex)` (matching the stack the player was on).
- **Why It Improves Experience:** Makes screen-reader play calm and focused while keeping keyboard navigation spatially continuous across folds.
- **Relevant Source Files:** `index.html`, `src/ui.js`
- **Exact Implementation Approach:** Remove `aria-live="polite"` from `#board` in `index.html:220`; store `focusedEngineIndex` from `document.activeElement.dataset.engineIndex` before `replaceChildren()` and restore to `cellNodes[layout.toVisible(focusedEngineIndex)] ?? cellNodes[0]`.
- **Expected Outcome:** Quiet `aria-pressed` interaction on taps; keyboard focus remains anchored on the logical stack across fold/unfold transitions.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `#board` has no `aria-live`; pressing fold then Tab/arrowing preserves logical stack index.
- **Verification Method:** Browser keyboard check + DOM attribute inspection.

### `POL-014` — Fix Leaderboard `(i)` scoring popover overlapping `"Global Leaderboard"` `<h1>`, and add `Escape`/outside dismiss + base scores
- **Status:** `DONE` *(Round 5)*
- **Category:** Visual Bug / Leaderboard UX | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 02, PASS 09, PASS 10, PASS 13, PASS 14
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 5 / 5` ÷ `2 / 1` = `4.15 / 1.60` → **Priority Score: `2.59`**
- **Screen / Component:** `leaderboard.html` (`#leaderboard-scoring-info` `.leaderboard-info-panel`)
- **Current Behaviour:** `.leaderboard-info` (`top: 0; right: 0`) drops a `310px`-wide panel at `y=92px`, overlapping the `"ard"` of `<h1>Global Leaderboard</h1>` by `142.7px` horizontally across all desktop viewports (`1366`–`2560`), and overlaps `Back to Game` / tabs on mobile, with no Escape/outside click dismiss. Copy omits concrete grid base scores.
- **Observed Problem:** Clicking `(i)` collides directly with the hero heading and leaves no keyboard Escape close.
- **Evidence:** Live Desktop measurement (`142.7px` horizontal overlap at `y=92` over `h1` `y=150..235`); Live Mobile `320×568`; `leaderboard.html:29-37`; `styles.css:640-713`; `src/rankedScore.js:1`.
- **Proposed Improvement:** Anchor `(i)` inside `.leaderboard-table-card` top-right beside the `Full Light / Half Light` toggle (or position `.leaderboard-info-panel` clear of `h1` with elevated `z-index`, subtle surface shadow, Escape + outside-click closing in `leaderboardPage.js`), and display exact grid base scores (`4×4: 15,000 · 5×5: 25,000 · 6×6: 35,000 · 7×7: 45,000 · 8×8: 50,000 (Half)`).
- **Why It Improves Experience:** Eliminates a glaring UI overlap, makes scoring math transparent, and meets WCAG 1.4.13 Escape dismissibility.
- **Relevant Source Files:** `leaderboard.html`, `styles.css`, `src/leaderboardPage.js`
- **Exact Implementation Approach:** Add `z-index: 10` on `.leaderboard-info[open]`, move `#leaderboard-scoring-info` right-aligned inside `.ranked-leaderboard-controls` (or top-right edge clear of the centered hero), wire Escape + outside `pointerdown`/`focusin` in `src/leaderboardPage.js`, and list base scores cleanly in `<p>`.
- **Expected Outcome:** Zero overlap with `"Global Leaderboard"` `h1` at `320px–2560px`; Escape/outside click closes popover and restores `<summary>` focus.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `getBoundingClientRect()` overlap between `.leaderboard-info-panel` and `#leaderboard-page-title` = `0px` across all viewports.
- **Verification Method:** Live browser bounding-box check at `320×568`, `1366×768`, `2560×1440`.

### `POL-015` — Fix mobile Leaderboard (`<= 360px`) horizontal clipping & empty/error table header exposure
- **Status:** `DONE` *(Round 5 — Choice A)*
- **Category:** Responsive / Error States | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 02, PASS 10, PASS 12, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 5` ÷ `2 / 1` = `3.95 / 1.60` → **Priority Score: `2.47`**
- **Screen / Component:** `leaderboard.html` `.leaderboard-table`, `.leaderboard-empty-state`, `.leaderboard-page-status`
- **Current Behaviour:** On `<= 620px`, `table-layout: fixed; min-width: 326px` crushes `Rank`/`Grid`/`Taps`/`Par` to `11%`, clips `Par` & `Ranked time` completely off-screen inside the `265px` scroll box at `320×568` (no scroll cue), truncates `Player`, and keeps empty `<thead>` visible on empty/error states with silent `#leaderboard-page-status: ""`.
- **Observed Problem:** `320px` and `360px` phone players cannot even see `Ranked time` without discovering invisible horizontal scroll, and empty/error states show an empty table skeleton.
- **Evidence:** Live Mobile browser audit (`320×568`: `scrollBox=265px`, `tableBox=326px`, `Ranked time` completely off-screen at `x=297..346`); `leaderboard.html:60-84`; `src/leaderboardPage.js:103-130`; `styles.css:953-975`.
- **Proposed Improvement:** On `<= 620px`, optimize column presentation cleanly (either `min-width: 0` with compact mobile columns hiding `Par`—keeping `Rank`, `Player`, `Score`, `Grid`, `Taps`, `Time`—OR subtle right-edge horizontal scroll gradient mask + generous `min-width` columns with `15`-char nickname fit); hide `.leaderboard-table-scroll` whenever `rows.length === 0` or `status === "error"`; give errors `role="alert"` + Retry button and `#leaderboard-empty-state` `role="status"`.
- **Why It Improves Experience:** Makes all key metrics scannable at `320×568` without awkward truncation and delivers clean, actionable empty/offline UI.
- **Relevant Source Files:** `leaderboard.html`, `styles.css`, `src/leaderboardPage.js`
- **Exact Implementation Approach:** Hide `.leaderboard-table-scroll` when empty/error in `leaderboardPage.js`, add Retry button cleanly on error, keep existing rows visible (`aria-busy="true"`) during background reloads, and refine `<= 420px` table widths (**Choice A Locked:** combine `Taps` & `Par` into a compact `Tap/Par` `4/3` column alongside `#`, `Player`, `Score`, `Grid`, `Time` so all data stays readable with zero horizontal scroll!).
- **Expected Outcome:** Zero clipped columns at `320×568`; clean empty/error states without dangling headers.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `leaderboard.html` table columns readable at `320×568` and `360×800`; empty & failed API responses hide `<table>` cleanly.
- **Verification Method:** Browser verification at `320×568`, `360×800`, `390×844` + mocked offline API response.

### `POL-016` — Upgrade `:focus-visible` indicators to >= 3:1 WCAG AA contrast across dark boards, Daily, modals & inputs
- **Status:** `DONE` *(Round 3)*
- **Category:** Accessibility / Contrast | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 3`
- **Relevant Passing Audits:** PASS 04, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 5` ÷ `2 / 1` = `3.95 / 1.60` → **Priority Score: `2.47`**
- **Screen / Component:** Global `:focus-visible`, `.board-cell`, `.lotus-mode-option`, `.primary-button`, `#leaderboard-name-input`, modal links
- **Current Behaviour:** Default focus uses sage green `rgba(88, 108, 84, 0.86)` (`2.44:1` on `.board-cell` `#1c2221`, `2.35:1` on `.board-frame`, `1.93:1` on Daily `#2b3645`, `1.38:1` on `.primary-button`); `.lotus-mode-option` uses `#f4ba62` (`1.38:1–1.60:1` on light paper); `#leaderboard-name-input` sets `outline: none`; links in `#about-darkenn-modal` lack focus rules.
- **Observed Problem:** Keyboard focus rings fail WCAG 2.2 AA `3.0:1` non-text contrast across almost every dark and light toggle control, plus `[data-wave]:focus-visible` shifts `outline-offset` `4px -> 5px`.
- **Evidence:** Verified contrast math (`2.44:1`, `1.93:1`, `1.56:1`); `styles.css:111-115, 1293-1303, 4020-4023, 4314`.
- **Proposed Improvement:** Use `#ffe3a6` (`--amber-soft`, `~11:1`) on dark boards, dark modals, and Daily background buttons (`body[data-play-view="daily"]`); use `var(--sage-dark)` (`#40533f`, `~7.5:1`) on light `.lotus-mode-option` & links; restore visible outline on `#leaderboard-name-input:focus-visible` (`rgba(245,240,232,0.5)` border + amber focus outline) and unify `outline-offset: 3px/4px` across waves.
- **Why It Improves Experience:** Makes keyboard focus unmistakably clear everywhere while feeling tailored to Darkenn's charcoal/gold/sage palette.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Update global focus tokens (`--focus-light: var(--sage-dark)`, `--focus-dark: var(--amber-soft)`), add context rules for `body[data-play-view="daily"]`, `.board-cell`, `.win-modal`, `.daily-overlay`, `.lotus-mode-option`, `.daily-profile-form input`, and `a:focus-visible`.
- **Expected Outcome:** All interactive `:focus-visible` indicators exceed `>= 3.0:1` contrast (mostly `> 6:1`), zero offset jump on tap.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Automated luminance audit confirms every focus state `>= 3.0:1` including Windows High Contrast / Forced Colors fallback.
- **Verification Method:** Keyboard Tab sweep across every screen + contrast calculation check.

### `POL-017` — Fix failing `< 4.5:1` AA text contrast across `--muted`, `.primary-button`, `.hint-used-label`, `.win-modal`, and Twitch button
- **Status:** `DONE` *(Round 3)*
- **Category:** Typography / Accessibility | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 3`
- **Relevant Passing Audits:** PASS 03, PASS 04, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `4 / 5 / 4 / 5` ÷ `2 / 1` = `4.45 / 1.60` → **Priority Score: `2.78`**
- **Screen / Component:** Secondary labels, Hall of Calm, Stats, Win Modal, Primary/Lotus buttons, Twitch sign-in, Ritual menu disabled item
- **Current Behaviour:** `--muted` (`#827e73`) is `3.18:1–3.79:1`; `.primary-button` & active lotus top `#6c7e65` is `2.95:1–4.08:1`; `.hint-used-label` `#d96a6a` is `3.16:1` (Casual) / `2.42:1` (Daily); `.win-modal` low-alpha gold labels are `3.12:1–3.53:1`; `.leaderboard-preview-header` `0.82` is `4.04:1`; Twitch top `#a658ff` is `3.85:1`; `.ritual-menu-action.is-disabled` is `2.62:1`.
- **Observed Problem:** Small tracked labels (`9.9px–11px`) across core UI fail WCAG 1.4.3 `4.5:1` contrast, reducing legibility in sunlight or low-brightness displays.
- **Evidence:** Calculated sRGB contrast ratios verified against exact hex/rgba colors in `styles.css:12, 516, 1010-1012, 1958, 2210, 2241, 2342, 2964, 3976, 4253`.
- **Proposed Improvement:** Tune `--muted` -> `#656157` (`4.97:1+`), `.primary-button` / `.toggle-slider` top stop -> `#4f634a` (`>= 5.3:1`), `.hint-used-label` -> `#a93737` on light cards & `#f2a29d` on dark cards, Win Modal gold labels alpha -> `0.78–0.85` (`~5.8:1+`) and `#campaign-win-note` -> `#d8e0c2`, `.leaderboard-preview-header` -> `var(--sage-dark)`, Twitch top stop -> `#823ae0` (`5.9:1`), and `.ritual-menu-action.is-disabled` -> `#656157`.
- **Why It Improves Experience:** Dramatically sharpens readability without drifting from Darkenn's warm stone, sage, and gold palette.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Update the 8 token/color rules cleanly in `styles.css`.
- **Expected Outcome:** All body, caption, button, and modal text achieves `>= 4.5:1` AA contrast.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Contrast ratios for every cited selector measure `>= 4.5:1`.
- **Verification Method:** Contrast checker & side-by-side screenshot inspection of Casual, Daily, and Win Modal.

### `POL-018` — Prevent keyboard focus loss across view transitions & guard Win Modal against colliding with open `#about-darkenn-modal`
- **Status:** `DONE` *(Round 4)*
- **Category:** Accessibility / State Machine | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 4`
- **Relevant Passing Audits:** PASS 06, PASS 12, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 5` ÷ `2 / 2` = `3.95 / 2.00` → **Priority Score: `1.98`**
- **Screen / Component:** View transitions (Daily start/practice/win-return/forfeit, Onboarding exit, Ritual Menu toast actions, Win vs About modals)
- **Current Behaviour:** Hiding overlays/dialogs during transitions (`start()`, `practice()`, `returnToDailyIdle()`, `confirmForfeitDaily()`, `exitOnboarding()`, fold-win, Ritual menu toast-only items) drops focus onto `document.body`; `#win-modal` can open underneath an open `#about-darkenn-modal` during the 680ms bloom and steal focus.
- **Observed Problem:** Keyboard-only and screen-reader players lose their cursor after starting a Daily run, exiting Tutorial, confirming Forfeit, or solving via a fold button.
- **Evidence:** `src/main.js:114-116, 606-642, 964-977, 1053-1063, 1131-1139`; `src/rankedDailyGame.js:192-243`; `src/ritualMenu.js:115-144`; `src/ui.js:714-797`.
- **Proposed Improvement:** Route every view switch through deterministic focus handoff (`#board .board-cell`, visible primary Daily CTA, `closeMenu({ restoreFocus: true })` for non-modal actions); defer `showWinModal` (or skip opening underneath) if `#about-darkenn-modal` is open, or apply `inert` consistently across win/forfeit/about modals via shared `openDialog`/`closeDialog`.
- **Why It Improves Experience:** Seamless, predictable keyboard flow through entire sessions without ever dropping into browser `<body>`.
- **Relevant Source Files:** `src/main.js`, `src/ui.js`, `src/ritualMenu.js`, `src/rankedDailyGame.js`
- **Exact Implementation Approach:** Add focus handoffs inside `renderBoard` / Daily transitions (`requestAnimationFrame(() => focusFirstBoardCell())` only when previous focus lived inside hiding overlay), fix `confirmForfeitDaily` to restore focus after `await rankedDaily.forfeit()`, restore `trigger.focus()` on toast-only menu actions, and synchronize Win vs About modal precedence.
- **Expected Outcome:** `document.activeElement` stays on a meaningful interactive control after every transition.
- **Estimated Effort:** `2` | **Regression Risk:** `2` | **Dependencies:** Coordinate with `POL-007`
- **Acceptance Criteria:** Complete keyboard-only session (Tutorial -> Full Light -> Fold solve -> Daily lobby -> About -> Forfeit) leaves zero focus drops to `document.body`.
- **Verification Method:** Keyboard-only QA playthrough checking `document.activeElement` after each step.

### `POL-019` — Complete Daily dark-mode theming across `.actions-card`, toggles, size buttons, Ritual menu, ghost buttons, `#modal-share`, & `.footer-ornament`
- **Status:** `DONE` *(Round 3)*
- **Category:** Visual Consistency / Theme Parity | **Type:** `[UX Judgement]` | **Tier:** `P1` | **Target Round:** `Round 3`
- **Relevant Passing Audits:** PASS 04, PASS 15, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `4 / 4 / 5 / 4` ÷ `2 / 1` = `4.20 / 1.60` → **Priority Score: `2.63`**
- **Screen / Component:** `body[data-play-view="daily"]` controls & `#win-modal #modal-share`
- **Current Behaviour:** Daily mode themes `.control-panel`, `.stats-card`, and page background to slate/ice-paper, while leaving `.actions-card`, `.lotus-mode-control`, `.daily-size-picker .option-button`, `.ritual-menu-button/popover`, and `.ghost-button` in warm beige/cream (`#fbf7ef`), `.win-modal #modal-share` bright cream-white, and `.footer-ornament` nearly invisible (`1.07:1`).
- **Observed Problem:** Side-by-side panels look unfinished (warm beige Controls right above cool slate Stats), and bright `#modal-share` glares beside the gold button on charcoal `#win-modal`.
- **Evidence:** Live Desktop capture (`Daily Challenge Half Light Lobby`); `styles.css:152-186, 389-397, 1797-1810, 2029-2043, 2406-2448, 2863-2926`.
- **Proposed Improvement:** Theme `.actions-card`, `.lotus-mode-control`, `.daily-size-picker .option-button`, `.ritual-menu-button/popover`, and `.ghost-button` under `body[data-play-view="daily"]` using `--daily-paper` / `--daily-paper-edge`; restyle `.win-modal .modal-actions .ghost-button` to match `.forfeit-modal`'s calm charcoal + amber hairline; darken Daily `.footer-ornament` contrast.
- **Why It Improves Experience:** Gives Daily Challenge unified nocturnal art direction across every surface and panel.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Add `body[data-play-view="daily"]` compound rules matching `.control-panel` (`--daily-paper`, `--daily-paper-edge`, `--daily-shadow`) and broaden `.forfeit-modal .modal-actions .ghost-button` to `.win-modal .modal-actions .ghost-button`.
- **Expected Outcome:** Crisp, unified slate-and-frosted-ice Daily UI and balanced dark Win Modal action pair.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Pair contrast check with `POL-017`
- **Acceptance Criteria:** Visual parity across `.control-panel`, `.actions-card`, toggles, and `.win-modal` buttons in both Casual and Daily themes.
- **Verification Method:** Side-by-side desktop & mobile screenshots in Daily mode + Win Modal.

### `POL-020` — Add fallback Return link on `auth-callback.html` when `window.opener` is lost or `window.close()` is blocked
- **Status:** `DONE` *(Round 1)*
- **Category:** Edge Cases / Auth Recovery | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 1`
- **Relevant Passing Audits:** PASS 12, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `5 / 1 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.80`**
- **Screen / Component:** `auth-callback.html`
- **Current Behaviour:** `authCallback.js` calls `window.opener?.postMessage(...)` and `window.close()` after `500ms`. If popup blocking, iOS Safari, or cross-origin opener loss stops `window.close()`, users see static `"You can close this window."` with no action.
- **Observed Problem:** Players authenticating via Twitch on iOS or mobile webviews can hit a navigation dead-end.
- **Evidence:** `auth-callback.html:9-14`; `src/authCallback.js:9-74`.
- **Proposed Improvement:** Render a calm `<a class="auth-callback-link" href="index.html?mode=daily">Return to Darkenn</a>` inside `auth-callback.html` (shown immediately on missing opener or after `~1200ms` if window did not close).
- **Why It Improves Experience:** Guarantees players never get trapped on the OAuth redirect page on mobile Safari or restricted popups.
- **Relevant Source Files:** `auth-callback.html`, `src/authCallback.js`
- **Exact Implementation Approach:** Include `<a id="auth-return-link" href="index.html?mode=daily" hidden>Return to Darkenn</a>` in `auth-callback.html`; reveal it whenever `!window.opener` or in a `1200ms` timer fallback (preserving clean `?mode=daily` return).
- **Expected Outcome:** Seamless return path even when `window.close()` is disallowed by the browser.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Pair lightweight CSS fix with `POL-027` / `POL-043`
- **Acceptance Criteria:** Opening `auth-callback.html` directly (no `opener`) displays the working `"Return to Darkenn"` link cleanly styled.
- **Verification Method:** Direct browser navigation to `/auth-callback.html` verifying visible link & navigation back to Daily.

### `POL-021` — Enable unified keyboard arrow navigation & roving `tabindex` across Half Light `4×4` and all Full Light boards
- **Status:** `DONE` *(Round 4)*
- **Category:** Accessibility / Keyboard | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 4`
- **Relevant Passing Audits:** PASS 06, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `4 / 2 / 4 / 5` ÷ `2 / 1` = `3.70 / 1.60` → **Priority Score: `2.31`**
- **Screen / Component:** `#board` keyboard interaction (Full Light `3×3`–`7×7`, Half Light `4×4`)
- **Current Behaviour:** `renderBoard` (`src/ui.js:599`) gates `wireFoldKeyboard` strictly behind `if (foldGame.size > 4)`.
- **Observed Problem:** Traversing a `7×7` Full Light board requires **49 `Tab` presses**, whereas `5×5` Half Light uses arrow keys + roving tabindex (`0`/`-1`), creating jarring inconsistency and excessive Tab stops.
- **Evidence:** `src/ui.js:526-546, 599`.
- **Proposed Improvement:** Generalize `wireFoldKeyboard` into `wireBoardKeyboard(cell, index, rows, columns)` used on ALL boards (`3×3`–`8×8`, Full Light & Half Light) with Arrow, Home, End, and roving `tabIndex`, plus accessible board role/hint (`aria-label` / description noting arrow-key navigation).
- **Why It Improves Experience:** Makes Darkenn genuinely fast and pleasant to play purely via keyboard across every single board.
- **Relevant Source Files:** `src/ui.js`, `index.html`
- **Exact Implementation Approach:** Replace `wireFoldKeyboard` with grid-agnostic `wireBoardKeyboard(cell, index, rows, columns)` driven from `#board` event delegation (`POL-044`), preserving roving active tile across taps and resetting smoothly on new stage.
- **Expected Outcome:** Arrow keys move smoothly row/column-wise on `3×3`, `4×4`, `7×7`, `8×8` alike; `Tab` crosses `#board` in 1 stop.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** ArrowRight/Down/Left/Up move focus logically on Casual `3×3`, Daily `4×4`, and Half Light `4×4` & `8×8`.
- **Verification Method:** Browser keyboard test across Full Light & Half Light grids.

### `POL-022` — Fix `"Next Stage"` 2-line wrap in Win Modal, `#forfeit-continue-btn` wrapping at `<= 390px`, & add safe Close/Inspect dismiss button on Win Modal
- **Status:** `DONE` *(Round 2)*
- **Category:** Mobile Layout / UX | **Type:** `[UX Judgement]` | **Tier:** `P1` | **Target Round:** `Round 2`
- **Relevant Passing Audits:** PASS 02, PASS 08, PASS 09, PASS 10
- **Scores (`I/F/C/Conf / E/R`):** `4 / 4 / 4 / 5` ÷ `2 / 1` = `4.20 / 1.60` → **Priority Score: `2.63`**
- **Screen / Component:** `#win-modal .modal-actions`, `#forfeit-modal .modal-actions`
- **Current Behaviour:** Live measurements show `"NEXT STAGE"` (`180×55.39px`) wraps onto 2 lines beside single-line `"SHARE"` (`188×55.39px`) on desktop and wraps into `92×51.7px` at `320×568`; `#forfeit-continue-btn` wraps `"CONTINUE CHALLENGE"` inside fixed `height: 52px` at `<= 390px`; `#win-modal` offers no tap/click close control to stay and admire/replay the cleared board on mobile.
- **Observed Problem:** Cropped/wrapped primary CTA labels look unpolished and mobile players cannot dismiss `#win-modal` without pressing `Next Stage` or knowing `Escape` exists.
- **Evidence:** Live Desktop (`180×55.39` 2-line vs `188×55.39`) & Mobile (`320×568`) browser telemetry; `styles.css:2406-2448, 2765-2778`; `index.html:360-437`.
- **Proposed Improvement:** Let `.modal-actions` buttons size fluidly without wrapping (`white-space: nowrap` or grid/flex wrap onto clean equal-width rows below `400px` with `min-height: 48px; height: auto`), harmonize `.win-modal .modal-actions` padding/tracking (`0.14em`), and add a quiet close button (`×`, `44×44px` hit target) or backdrop click dismiss on `#win-modal`.
- **Why It Improves Experience:** Gives `#win-modal` crisp single-line CTA alignment on desktop & `320px` mobile and lets players dismiss or inspect their board cleanly on touch devices.
- **Relevant Source Files:** `index.html`, `styles.css`, `src/ui.js`, `src/main.js`
- **Exact Implementation Approach:** Add `#win-modal-close` button (top-right inside `.win-modal` matching `.about-darkenn-close` SVG aesthetic) + backdrop click handler calling `onClose`; switch `.modal-actions` on `<= 420px` to full-width clean vertical or balanced row with `min-height: 48px` and unified `letter-spacing: 0.14em` so `"Next Stage"` stays 1 line at desktop & mobile.
- **Expected Outcome:** Single-line `"Next Stage"` aligned within `0px` baseline of `"Share"` at desktop; crisp zero-wrap buttons at `320×568`; easy touch dismissal.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** `POL-001`, `POL-007`
- **Acceptance Criteria:** `"Next Stage"`, `"Share"`, `"Continue Challenge"`, and `"Forfeit Daily"` never wrap mid-phrase unexpectedly or clip vertical height at `320px`, `390px`, `1366px`.
- **Verification Method:** Browser inspection of Win & Forfeit modals at `320×568`, `390×844`, `1366×768`.

### `POL-023` — Show calm `"All lights off — unfold to finish"` visual cue when Half Light board is cleared while folded
- **Status:** `DONE` *(Round 7)*
- **Category:** Gameplay Clarity / Discoverability | **Type:** `[UX Judgement]` | **Tier:** `P1` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 01, PASS 06, PASS 08, PASS 09, PASS 14
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 5 / 5` ÷ `1 / 1` → **Priority Score: `4.15`**
- **Screen / Component:** Casual & Daily Half Light `#board` / `#fold-actions` when `isBoardSolved(board) && orientation !== "none"`
- **Current Behaviour:** Clearing all lights while folded (`vertical`, `horizontal`, or `both`) keeps the board dark and timer ticking with zero visual indicator to unfold; only Hint reveals it in hidden SR text.
- **Observed Problem:** New Half Light players think the game froze or broke when every tile is dark and the win modal does not open.
- **Evidence:** `src/foldGame.js:229-231` (`finishIfDark`); `src/ui.js:445-492`.
- **Proposed Improvement:** Whenever `isBoardSolved(foldGame.board) && foldGame.orientation !== "none"`, display a calm subtle status line directly above `.fold-actions` (e.g. `"All lights off — unfold to finish"`) and softly highlight the active gold `.fold-button`(s) with a subtle gentle ring pulse (zero animation under reduced motion, no solver leak since the visible board itself is already 100% dark!).
- **Why It Improves Experience:** Removes the #1 Half Light confusion moment without compromising rule integrity (`isBoardSolved` is already trivially visible on screen).
- **Relevant Source Files:** `src/ui.js`, `styles.css`, `index.html`
- **Exact Implementation Approach:** Reuse a visible compact status element `#fold-board-cue` (or make `#fold-status` cleanly styled & non-hidden only when needed for cue/hint) when `isBoardSolved(foldGame.board) && foldGame.orientation !== "none"`. Note: verify Ranked Daily eligibility — zero hidden info is leaked because all folded stacks currently on screen have zero lit bulbs!
- **Expected Outcome:** First-time players immediately understand `"unfold"` completes the puzzle; timer continues cleanly per rules until actual unfold.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Folding Stage 1, tapping row 2 col 1 -> board goes dark -> `"All lights off — unfold to finish"` appears smoothly until Left is unfolded.
- **Verification Method:** Browser playtest on Half Light Stage 1 & Daily Practice.

### `POL-024` — Uncover Practice CTA on solved/forfeited/closed Daily lobbies & indicate already-played grids in Daily size picker
- **Status:** `DONE` *(Round 9)*
- **Category:** Daily UX / Cognitive Load | **Type:** `[UX Judgement]` | **Tier:** `P1` | **Target Round:** `Round 9`
- **Relevant Passing Audits:** PASS 08, PASS 09, PASS 12, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 5` ÷ `3 / 1` = `3.95 / 2.20` → **Priority Score: `1.80`**
- **Screen / Component:** Daily Challenge overlay (`#daily-replay-btn`, `#daily-size-picker`, `#daily-retry-btn`)
- **Current Behaviour:** Once a grid is `solved`, `forfeited`, `expired`, or `rankedOpen === false`, `#daily-replay-btn` stays hidden (only shown for historical date URLs), leaving **zero buttons** on the lobby card; meanwhile `4×4`–`8×8` size buttons show no marker for which grids were already cleared/forfeited today without clicking each one and waiting for `status`. Future dates (`?date=2099-01-01`) erroneously show `"Try Again"`.
- **Observed Problem:** Players wanting to replay today's completed board for fun/practice hit a dead lobby; picking among 5 grids feels blind.
- **Evidence:** `src/ui.js:206-303`; `src/rankedDailyGame.js:98-145, 279-311`.
- **Proposed Improvement:** Show `#daily-replay-btn` (`"Practice Board"`) when `rankedDaily.status === "ready"` and today's attempt is `solved`/`forfeited`/`expired` or ranked is closed (when challenge exists on server); guard `#daily-retry-btn` against non-transient invalid future dates (showing `"Today's Challenge"` instead); optionally cache session-observed grid statuses (`solved`/`forfeited`/`running`) cleanly onto `#daily-size-picker` badges as the player checks sizes (or expose summary map if returned by `daily-ranked` without DB schema change).
- **Why It Improves Experience:** Replaces dead-end lobbies with joyful Replay/Practice and reduces multi-grid trial-and-error clicking.
- **Relevant Source Files:** `src/ui.js`, `src/rankedDailyGame.js`, `styles.css`
- **Exact Implementation Approach:** Update `dailyReplayButton.hidden` condition in `ui.js:291` to `!(historicalLink || (isDailyIdle && rankedReady && !canRank && canPracticeSelectedSize))` (relabeled `"Practice Board"`), hide `#daily-retry-btn` for explicit non-existent future-date unavailability, and track per-session `sizeStatuses[date][ruleset][size]` in `rankedDailyGame.js` for subtle check/dot markers on `#daily-size-picker` buttons.
- **Expected Outcome:** Zero dead-button lobbies when Daily is ready; clear practice button for solved/closed puzzles.
- **Estimated Effort:** `3` | **Regression Risk:** `1` | **Dependencies:** Sync copy with `POL-060`
- **Acceptance Criteria:** Solved or closed Daily lobby renders `"Practice Board"`; future date renders `"Today's Challenge"` without broken `"Try Again"`.
- **Verification Method:** Unit tests on `renderDailyResult` + simulated Daily states in browser.

### `POL-025` — Fix post-sign-in toast mismatch & streamline Ritual Menu Daily Sign-In / About locking
- **Status:** `DONE` *(Round 9)*
- **Category:** Microcopy / Navigation Friction | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 9`
- **Relevant Passing Audits:** PASS 09, PASS 12, PASS 14, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `3 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.60`**
- **Screen / Component:** Auth login toasts (`src/main.js`) & Ritual Menu (`src/ritualMenu.js`)
- **Current Behaviour:** `refreshAuthAfterPopup()` (`main.js:340`) and `handleGoogleCredential()` (`main.js:385`) unconditionally toast `"Signed in. Choose a leaderboard name before starting Daily."` even if the returning player already has a nickname (`profileStatus === "ready"`); `initializeAuth()` (`main.js:317`) does the reverse; Ritual Menu's `"Sign in from Daily"` leaves the player in Casual and prints a dead instruction toast (`"Open Daily Challenge to sign in..."` even if already on Daily); and `isRitualMenuLocked()` disables `"About Darkenn"` during Daily runs and unranked Daily Practice.
- **Observed Problem:** Confuses returning players on login, adds a pointless click from the menu, and blocks rules/contact reading during Practice.
- **Evidence:** `src/main.js:126-143, 317, 340, 385, 1037-1039`; `src/ritualMenu.js:38-67, 115-144`.
- **Proposed Improvement:** Branch post-auth toast cleanly on `state.profileStatus === "ready"`; make Ritual Menu `"Sign in for Daily"` directly navigate to the Daily lobby (respecting Casual session retention or active-run guard); allow `"About Darkenn"` to open during Daily Practice & pause/guard cleanly only on `"First Light Tutorial"` while a ranked run is active. Also fix `onAuthUnavailable` copy (`"Google sign-in..."` -> `"Account sign-in..."`).
- **Why It Improves Experience:** Eliminates contradictory login messages and makes Ritual Menu actions directly helpful instead of lecturing players to click elsewhere.
- **Relevant Source Files:** `src/main.js`, `src/ritualMenu.js`
- **Exact Implementation Approach:** Add shared `toastSignedIn()` helper checking `state.profileStatus === "ready"` (`Signed in as ${state.profileNickname}.`); make `onContinueWithGoogle` (renamed `onOpenDailyAuth`) invoke `setGameMode("daily")` when safe; unlock `"about"` action during Daily Practice / pause cleanly.
- **Expected Outcome:** Returning players see `"Signed in as <Name>."`; clicking Sign-in in menu navigates directly to the Daily lobby when not in an active ranked attempt.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** All 3 login entry paths show accurate profile-aware toasts; menu sign-in opens Daily lobby from Casual cleanly.
- **Verification Method:** Unit assertions + browser check of Ritual Menu & Daily login toast flow.

### `POL-026` — Replace `724.6 KB` `sound-icon.png` with inline minimalist `<svg class="outline-icon">` matching `.ritual-menu-button`
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Visual Cohesion | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 01, PASS 02, PASS 11, PASS 15, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `4 / 5 / 5 / 5` ÷ `2 / 1` = `4.65 / 1.60` → **Priority Score: `2.91`**
- **Screen / Component:** `#sound-toggle` in `.corner-tools` (`index.html:579-582`)
- **Current Behaviour:** `sound-icon.png` is a `724,616 B` `1254×1254` dark realistic stone PNG with `8–9%` transparent margins (`36×37px` visible box inside `44×44px`), colliding aesthetically with the crisp `1.5px`-stroke cream `.ritual-menu-button` next to it, while `.sound-toggle::after` mute diagonal extends into the padding.
- **Observed Problem:** Single UI icon accounts for **30.3% of initial image payload**, causes an obvious aesthetic mismatch in the top-right header, and lacks `width`/`height` attributes.
- **Evidence:** `ls` size `724,616 B`; `index.html:579-582`; `styles.css:2854-2874, 2981-3028`; `.assetsignore:25`.
- **Proposed Improvement:** Render `.sound-toggle` with the exact cream/sage button chrome of `.ritual-menu-button` (`44×44px`, `14px` radius, `1px` border, Daily dark-theme parity) and a clean inline `<svg class="outline-icon">` speaker + sound waves (switching seamlessly to a crisp muted-speaker slash path when `.is-muted`). Delete `sound-icon.png`.
- **Why It Improves Experience:** Immediately unifies Darkenn's opening header aesthetic while removing **724 KB (~6.3 MB decoded RAM)** from every page load.
- **Relevant Source Files:** `index.html`, `styles.css`, `.assetsignore`, `tests/releaseAssets.test.mjs`, delete `assets/theme-zen/art/sound-icon.png`
- **Exact Implementation Approach:** Replace `<img>` inside `#sound-toggle` with a clean `20×20` inline `<svg viewBox="0 0 20 20">` speaker/wave/slash SVG; copy `.ritual-menu-button` surface tokens cleanly onto `#sound-toggle`; remove `sound-icon.png` from filesystem and `.assetsignore`.
- **Expected Outcome:** Cohesive top-right header utility pair (`Menu` + `Sound`), zero PNG fetch, faster FCP/LCP.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `tests/releaseAssets.test.mjs` passes; muted/unmuted speaker icon aligns to `0px` with `.ritual-menu-button` at `320px–2560px`; network payload drops by `~724 KB`.
- **Verification Method:** Network size check + screenshots of Casual & Daily `.corner-tools`.

### `POL-027` — Remove duplicate `mist-bottom-left-o.webp` (`95 KB`), swap oversized `296 KB` favicon on `leaderboard.html`, slim `auth-callback.html` (`~405 KB`), & gate hidden mobile stones art
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Network Weight | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 11, PASS 15, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `4 / 5 / 4 / 5` ÷ `2 / 1` = `4.45 / 1.60` → **Priority Score: `2.78`**
- **Screen / Component:** Global art assets, `leaderboard.html:9`, `auth-callback.html:7`, mobile `styles.css:2748`
- **Current Behaviour:** `mist-bottom-left-o.webp` & `mist-bottom-left.webp` are byte-identical (`94,678 B`) downloaded twice; `leaderboard.html` loads `295,854 B` `brand-top-ring.webp` as its favicon; `auth-callback.html` downloads `111 KB` `styles.css` + `296 KB` WebP for a `500ms` closing popup; phones `<= 560px` download `241 KB` of `.decor-stones-bottom-left` art that CSS hides via `display: none`.
- **Observed Problem:** Wastes `> 800 KB` of redundant/invisible binary downloads and extra decoded textures.
- **Evidence:** File byte sizes & MD5/SHA256 verification; `styles.css:47-48, 261-268, 2748`; `leaderboard.html:9`; `auth-callback.html:7, 11`.
- **Proposed Improvement:** Delete `mist-bottom-left-o.webp` and point single mist layer to `mist-bottom-left.webp`; change `leaderboard.html:9` favicon to `/favicon.ico` + `/favicon-32x32.png`; give `auth-callback.html` lightweight self-contained inline `<style>` + inline SVG ring (`< 2 KB`); wrap `.decor-stones-bottom-left::before` `background-image` inside `@media (min-width: 561px)`.
- **Why It Improves Experience:** Cuts redundant traffic and mobile data/memory footprint dramatically with zero visual regression.
- **Relevant Source Files:** `styles.css`, `leaderboard.html`, `auth-callback.html`, `.assetsignore`, delete `assets/theme-zen/art/mist-bottom-left-o.webp`
- **Exact Implementation Approach:** Apply the 4 targeted asset/CSS changes and run `tests/releaseAssets.test.mjs` to ensure `.assetsignore` stays exact.
- **Expected Outcome:** Zero duplicate downloads; `auth-callback.html` loads instantaneously; mobile phones save `~241 KB` hidden art.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `tests/releaseAssets.test.mjs` passes; `0` 404s; mobile payload drops significantly.
- **Verification Method:** Browser Network tab payload check on desktop `index.html`, `390×844` mobile, `leaderboard.html`, and `auth-callback.html`.

### `POL-028` — Fix `.fold-flap` z-index (`1` behind hinge `2` & hints `4`) and prevent upside-down mirrored backface during 90°–180° turn
- **Status:** `DONE` *(Round 6)*
- **Category:** Motion / Game Board Craftsmanship | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 05, PASS 07
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 5 / 5` ÷ `2 / 1` = `4.15 / 1.60` → **Priority Score: `2.59`**
- **Screen / Component:** Half Light `.fold-flap` (`src/foldAnimation.js:46-66`, `styles.css:1462-1535`)
- **Current Behaviour:** `.fold-flap` uses `z-index: 1` (sliding underneath `#board::before/::after` hinges at `z-index: 2` and `.is-hinted` stationary tiles at `z-index: 3/4`) and keeps opacity at `1` past `90deg` up to `offset: 0.82` (`164ms`), exposing mirrored/upside-down old bulbs directly on top of the post-fold board.
- **Observed Problem:** Physically breaks the tactile paper-fold illusion mid-turn and clips behind hints/hinge bars.
- **Evidence:** `styles.css:1462-1480, 1520-1535, 1710`; `src/foldAnimation.js:46-66`.
- **Proposed Improvement:** Elevate `#board > .fold-flap { z-index: 5; }`; render a clean matte paper back (`transform-style: preserve-3d; backface-visibility: hidden;` paired with a subtle charcoal backing face, OR cross-fade opacity cleanly right around the `90deg` edge (`offset: 0.45..0.52`) when the flap passes perpendicular to the camera).
- **Why It Improves Experience:** Turns every fold/unfold into a crisp, physical folded-paper movement with zero z-fighting or ghostly inverted bulbs.
- **Relevant Source Files:** `styles.css`, `src/foldAnimation.js`
- **Exact Implementation Approach:** Set `z-index: 5` on `.fold-flap`; tune keyframes in `src/foldAnimation.js:48-58` to cross-fade cleanly through `offset: 0.48` (`90deg`) or mount a simple `::after` charcoal back face under `preserve-3d` (verify WAAPI Safari/Chromium cleanly — opacity cross-fade at `90deg` is rock-solid across all engines, and testing both shows whether `preserve-3d` clips cleanly inside `#board`).
- **Expected Outcome:** Flap sweeps cleanly *over* hinges and stationary hinted cells without mirrored artifacts.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Slow-motion capture (or WAAPI time-scrubbed test) shows `.fold-flap` above hinges & hints cleanly fading across `90deg`.
- **Verification Method:** Browser visual check on `4×4` & `8×8` single and reverse folds.

### `POL-029` — Smooth Liquid Light CSS/Canvas handoff snaps (`t=0` border snap, `t=450ms` glint pop, & `-1px` late hover bounce)
- **Status:** `DONE` *(Round 8)*
- **Category:** Motion / Board Craftsmanship | **Type:** `[UX Judgement]` | **Tier:** `P1` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 05, PASS 06, PASS 07
- **Scores (`I/F/C/Conf / E/R`):** `4 / 5 / 5 / 4` ÷ `3 / 2` = `4.45 / 2.60` → **Priority Score: `1.71`**
- **Screen / Component:** `[data-wave]` cells (`src/liquidLight.js:52-56, 114-121, 170-173`, `styles.css:1316-1406`)
- **Current Behaviour:** At `t=0`, adding `[data-wave]` immediately removes `.is-on` borders/glows on tiles turning OFF *and* on mixed Half Light stacks staying lit (`removeProperty("--wave-settle")`), forcing a sudden dark border snap `148ms` before the sink drains; at `t=450ms`, stripping `[data-wave]` pops CSS `88px` outer glow, `::after` specular glint, and `.board-cell:hover` `-1px` lift on in 1 frame.
- **Observed Problem:** Subconsciously creates a subtle "pop" at the start and end of every Liquid Light tap animation.
- **Evidence:** `src/liquidLight.js:52-56, 114-121, 170-173`; `styles.css:1330-1406`.
- **Proposed Improvement:** Keep `--wave-settle: 1` at start for stacks staying lit, ramp `--wave-settle` smoothly down (`1 -> 0`) on lit->off draining tiles, apply `--wave-settle` alpha scaling to `.is-on::after` specular glint, clamp `--wave-settle` to `1` on final settle, and remove `transform: none` / `transition: none` on `transform` from `[data-wave]` (keeping `:hover` inside `@media (hover: hover)`).
- **Why It Improves Experience:** Makes Liquid Light feel like one continuous, cohesive glass-and-oil shimmer from finger press to settled glow.
- **Relevant Source Files:** `src/liquidLight.js`, `styles.css`
- **Exact Implementation Approach:** Compute per-slot `fromLit`/`toLit` in `liquidLight.js` `reconcile`, interpolate `--wave-settle` cleanly (`fromLit && !toLit` drains `1 -> 0`; `!fromLit && toLit` rises `0 -> 1` in final tail; `fromLit && toLit` stays `1`), add `opacity: var(--wave-settle, 1)` on `.board-cell[data-wave].is-on::after` instead of `content: none`, and preserve button hover transform independently of `[data-wave]`.
- **Expected Outcome:** Zero visual snap at `t=0` and zero sudden glint/hover pop at `t=450ms`.
- **Estimated Effort:** `3` | **Regression Risk:** `2` | **Dependencies:** None
- **Acceptance Criteria:** High-speed click inspection shows continuous fade-out on lit->off cells, preserved rim on staying-lit stacks, smooth glint emergence, and no delayed hover hop.
- **Verification Method:** `tests/liquidLight.test.mjs` + live Chromium slow-replay visual check.

### `POL-030` — Eliminate per-frame CPU SVG filter re-rasterization on desktop `#ink-overlay` and clean up ink timer re-entry
- **Status:** `DONE` *(Round 8)*
- **Category:** Performance / Animation Smoothness | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 07, PASS 11, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 5 / 4` ÷ `3 / 2` = `3.95 / 2.60` → **Priority Score: `1.52`**
- **Screen / Component:** Desktop win bloom (`index.html:440-478`, `src/inkTransition.js:59, 90-124`)
- **Current Behaviour:** `playSvgInk()` animates circle radius attribute `r` (`0px -> ~1833px`) across 3 stacked SVG filters (`21` total octaves of `feTurbulence` + `scale="240"` `feDisplacementMap` + `stdDeviation="22"` blur over `-190%..480%` regions) for `2500ms` — invalidating `SourceGraphic` and forcing full CPU filter re-evaluation every single frame even for 2s behind the modal. `playInkTransition` also fails to clear `_modalTimer` / `_fastTimer` on re-entry.
- **Observed Problem:** Drops frames heavily on software/Retina/Safari/Firefox GPUs right as the Win Modal animates in.
- **Evidence:** `index.html:440-478`; `src/inkTransition.js:59, 90-124`.
- **Proposed Improvement:** Clear `_modalTimer`/`_fastTimer` at the start of `playInkTransition()`; keep the organic 3-layer SVG watercolor aesthetic at fixed `r` in an offscreen/pre-filtered group (or tighter `-35%..170%` region + 3-4 octaves) and animate GPU `transform: scale(0) -> scale(1)` on `#ink-group` / layers (plus opacity), OR rasterize the filtered stamp once onto a cached `<canvas>` / bitmap and animate `scale()` smoothly at 60/120fps!
- **Why It Improves Experience:** Preserves Darkenn's signature sumi-e ink win bloom on desktop at locked 60–120fps with zero stutter as the modal opens.
- **Relevant Source Files:** `index.html`, `src/inkTransition.js`, `styles.css`
- **Exact Implementation Approach:** Set static final `r` on each `.ink-layer` (rendered once when `#ink-overlay` becomes visible, tightened filter regions `-35%..170%` and `numOctaves="3|3|3"`), set `transform-box: fill-box; transform-origin: center;`, and WAAPI-animate `transform: scale(0) -> scale(1)` (`fill: "forwards"`, staggered layer scales matching `1.28 / 1.10 / 1.00`). Add timer guards matching `resetInkTransition()`.
- **Expected Outcome:** Identical organic watercolor bloom look running completely on compositor-cached filter layers.
- **Estimated Effort:** `3` | **Regression Risk:** `2` | **Dependencies:** None
- **Acceptance Criteria:** Solving puzzles repeatedly shows butter-smooth modal entry without main-thread frame spikes; resetting cancels timers cleanly.
- **Verification Method:** DevTools Performance trace during win transition + `tests/liquidWin.test.mjs`.

### `POL-031` — Close remaining `prefers-reduced-motion: reduce` CSS & onboarding copy gaps
- **Status:** `DONE` *(Round 8)*
- **Category:** Accessibility / Motion | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 07, PASS 13, PASS 14
- **Scores (`I/F/C/Conf / E/R`):** `4 / 2 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.70`**
- **Screen / Component:** `.toast`, buttons, `.sound-toggle::after`, `body.is-solving-transition`, First Light Step 0
- **Current Behaviour:** Under `prefers-reduced-motion: reduce`, `.toast` keeps `translate(-50%, 8px)` resting transform so it jumps `8px` cleanly during fade; `.primary-button`, `.ghost-button`, `.daily-size-picker .option-button`, `.leaderboard-trigger`, `.onboarding-skip`, `.onboarding-light-button`, `.daily-provider-btn`, `.sound-toggle::after`, and `body.is-solving-transition` still run transitions/hover lifts; First Light Step 0 tells reduced-motion users `"Watch one move"` even though `.tutorial-phases` and flip previews are hidden/frozen; static `.tutorial-tap-label` sits low-contrast over a lit yellow bulb.
- **Observed Problem:** Violates `AGENTS.md` Rule 5 and WCAG 2.3.3 reduced-motion expectations.
- **Evidence:** `styles.css:2118, 2825-2832, 3006, 3893-3911, 4051-4058`; `src/onboarding.js:21, 280`.
- **Proposed Improvement:** Expand `@media (prefers-reduced-motion: reduce)` to reset `.toast { transform: translate(-50%, 0); }`, set `transition: none; transform: none` on all button hover/active selectors, `.sound-toggle::after`, and `body.is-solving-transition`, hide `.tutorial-phases` with `display: none` (removing empty gap), add a crisp dark scrim behind static `.tutorial-tap-label`, and adjust Step 0 copy under reduced motion (`"Check the highlighted light and its four neighbours, then tap it."`).
- **Why It Improves Experience:** Guarantees complete, serene instant-state reduced motion with readable static cues.
- **Relevant Source Files:** `styles.css`, `src/onboarding.js`
- **Exact Implementation Approach:** Consolidate reduced-motion CSS overrides inside the existing `@media (prefers-reduced-motion: reduce)` block in `styles.css`; use `prefersReducedMotion()` inside `onboarding.js` `TUTORIAL_STEPS[0]` copy selection.
- **Expected Outcome:** Zero transform jumps or unsolicited motion under OS reduced-motion setting.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Playthrough with Chromium `prefers-reduced-motion: reduce` shows zero CSS transitions/movements across toast, buttons, ink bloom, and onboarding.
- **Verification Method:** Browser check with `emulateMedia({ reducedMotion: "reduce" })`.

### `POL-032` — Fix `.decor-stats-stones` overlapping Stats labels & center the 3-column desktop grid cleanly
- **Status:** `DONE` *(Round 5)*
- **Category:** Visual Refinement / Alignment | **Type:** `[UX Judgement]` | **Tier:** `P1` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 01, PASS 02, PASS 03
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 5 / 5` ÷ `1 / 1` → **Priority Score: `4.30`**
- **Screen / Component:** `.game-layout` columns & `.stats-card` `.decor-stats-stones`
- **Current Behaviour:** `.game-layout` uses asymmetric columns (`minmax(240px, 315px) minmax(360px, 1fr) minmax(260px, 330px)`), offsetting the center board **`7.5px` left of viewport center**; inside `.stats-card`, `.decor-stats-stones` background art sits directly behind `"Best Moves"`, `"Best Time"`, and `"Total Solved"` labels reducing readability.
- **Observed Problem:** Visually noticeable text-on-art contrast clutter inside Stats and subtle desktop horizontal off-centering.
- **Evidence:** Live Desktop inspection (`315px` vs `330px` columns -> `7.5px` shift; stones overlapping Personal History labels); `styles.css:334, 1989-2003`.
- **Proposed Improvement:** Equalize `.game-layout` left and right side column tracks cleanly (`minmax(260px, 324px) minmax(360px, 1fr) minmax(260px, 324px)`) so the board sits at exact `0.0px` screen center; push `.decor-stats-stones` softly right/lower with lower opacity (`0.22–0.32`) or soft mask gradient behind text (`mask-image: linear-gradient(to left, black, transparent)` / subtle bottom-right placement).
- **Why It Improves Experience:** Gives Darkenn true mathematical board centering and crisp, unobstructed stat readability while keeping the tranquil zen stone touch.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Update `grid-template-columns` at `styles.css:334`; lower `.decor-stats-stones` opacity + push slightly bottom-right (`opacity: 0.28` + left-fade alpha mask or `.stats-list` z-index + soft paper veil) so text contrast stays high across both Casual & Daily cards.
- **Expected Outcome:** `0.00px` board center offset; Personal History labels read effortlessly over subtle background pebble silhouette.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Desktop screenshots at `1366×768` and `1920×1080` show exact symmetric side panels and readable Stats rows.
- **Verification Method:** Bounding-box horizontal center measurement + visual screenshot check.

### `POL-033` — Protect `#win-modal` and `leaderboard.html` against 15-character uppercase nicknames (`WWWWWWWWWWWWWWW`) and `60:00+` / `3600.00s+` timers
- **Status:** `DONE` *(Round 2)*
- **Category:** Edge Cases / Responsive Typography | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 2`
- **Relevant Passing Audits:** PASS 03, PASS 10, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `3 / 2 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.35`**
- **Screen / Component:** `#daily-submit-result` (`index.html:394`), `.leaderboard-table` (`leaderboard.html`), `src/timer.js:67-76`
- **Current Behaviour:** `.daily-submit-result` 2-col cells omit `min-width: 0` & `overflow-wrap: anywhere` so `WWWWWWWWWWWWWWW` overflows `87px` mobile column; `formatTime(-1)` returns `"-1:-1"`, `>= 3600s` shows `"60:00"`, and `formatTimeMs(3600000)` shows `"3600.00s"` (overflowing small leaderboard cells).
- **Observed Problem:** Max-length allowed nicknames (`[A-Za-z0-9]{15}`) and long puzzle runs break mobile layouts.
- **Evidence:** `styles.css:890-897, 953-975, 2322-2353`; `src/timer.js:67-76`.
- **Proposed Improvement:** Add `min-width: 0` on `.daily-submit-result div` + `overflow-wrap: anywhere` (or `ellipsis` on `.player-cell`) and clamp negative seconds in `formatTime`; format `>= 3600s` cleanly (`h:mm:ss` in `formatTime`, `Xh Ym` or compact `h:mm:ss.cc`? Check carefully: keep exact fractional seconds readability or single-line wrapping protection + wider time column cleanly — preserve `"ss.dds"` under 1 hour so existing formatting expectations & tests stay intact while formatting `>= 3600s` cleanly or widening cell + clamping `< 0` to `00:00`!).
- **Why It Improves Experience:** Prevents extreme valid player inputs or long pauses from ever visually corrupting modals or leaderboards.
- **Relevant Source Files:** `styles.css`, `src/timer.js`, `tests/timer.test.mjs`
- **Exact Implementation Approach:** Add `min-width: 0` + `overflow-wrap: anywhere` on `.daily-submit-result > div` and `strong`; add `Math.max(0, Math.floor(totalSeconds))` clamp in `formatTime` (and add `"1:00:00"` formatting when `>= 3600`? Verify `tests/timer.test.mjs` expectations first!).
- **Expected Outcome:** `WWWWWWWWWWWWWWW` & `99:59+` / negative edge inputs never break borders or overflow columns.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Check `tests/timer.test.mjs` before changing `formatTime` >= 3600s
- **Acceptance Criteria:** `WWWWWWWWWWWWWWW` fits cleanly inside `#win-modal` at `320×568` & leaderboard rows at `390×844`; `tests/timer.test.mjs` passes.
- **Verification Method:** Unit tests (`node --test tests/timer.test.mjs`) + browser DOM test injecting 15-`W` nickname.

### `POL-034` — Fix `?v=` cache-bust mismatches causing duplicate runtime `config.js` & `timer.js` module instances
- **Status:** `DONE` *(Round 12)*
- **Category:** Frontend Architecture / Caching | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 11, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 4 / 5` ÷ `1 / 1` → **Priority Score: `4.10`**
- **Screen / Component:** Native ES module imports across `src/*.js` and HTML pages
- **Current Behaviour:** `src/main.js` imports `./config.js?v=fold-r1` and `./timer.js?v=daily-ranked-r1`, while `src/rankedDailyGame.js` imports `./config.js` and `src/ui.js`, `src/share.js`, `src/leaderboardPage.js` import `./timer.js` with no `?v=`. Also `board.js`, `solver.js`, and `sound.js` lack `?v=` tokens across importers.
- **Observed Problem:** Native ESM treats `./timer.js` and `./timer.js?v=daily-ranked-r1` as two distinct modules — forcing duplicate HTTP fetches, parsing, and module registry instances, and risking stale cached versions after deploys (`AGENTS.md` Rule 2).
- **Evidence:** Direct import audit across `src/main.js:1, 40`, `src/rankedDailyGame.js:1`, `src/ui.js:1`, `src/share.js:1`, `src/leaderboardPage.js:10`.
- **Proposed Improvement:** Standardize matching `?v=` cache-bust tokens across every importer of `config.js`, `timer.js`, `board.js`, `solver.js`, and `sound.js`, and verify in a quick unit test (`tests/releaseAssets.test.mjs`) that no shipped module is imported with conflicting `?v=` query strings!
- **Why It Improves Experience:** Eliminates duplicate module instantiation cleanly and prevents `#1` Cloudflare stale-asset deploy bugs permanently.
- **Relevant Source Files:** `src/*.js`, `tests/releaseAssets.test.mjs`, `index.html`, `leaderboard.html`
- **Exact Implementation Approach:** Align all `?v=` tokens across importers and add a pure assertion inside `tests/releaseAssets.test.mjs` failing if any module is imported with mismatched `?v=` tokens!
- **Expected Outcome:** Zero duplicate module fetches in Chrome Network tab; automated regression test enforces cache-token consistency forever.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Each `.js` file appears at most once in browser Network waterfall; `tests/releaseAssets.test.mjs` checks token uniformity.
- **Verification Method:** `node --test tests/releaseAssets.test.mjs` + DevTools Network module list check.

### `POL-035` — Deduplicate repeated `loadLeaderboardPreview()` fetches and prevent empty table collapse flash on `leaderboard.html`
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Perceived Latency | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 01, PASS 11
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.85`**
- **Screen / Component:** `Hall of Calm` (`src/main.js`, `src/rankedDailyGame.js`) & `Global Leaderboard` (`src/leaderboardPage.js`)
- **Current Behaviour:** Switching to Daily, initializing auth, or clicking a Daily grid size (`4×4..8×8`) fires `loadLeaderboardPreview()` twice (before and after `refresh()`), even though Hall of Calm depends only on `ruleset` (never `gridSize`); `leaderboardPage.js:104` clears `renderRows([])` before async fetch resolves, collapsing the 100-row table to `0px` and causing a visual jolt.
- **Observed Problem:** Wastes Supabase RPC/DB queries, creates flicker on Hall of Calm rows, and causes visible table collapse flash when switching tabs on `leaderboard.html`.
- **Evidence:** `src/main.js:120-123, 190-218, 318, 326-327`; `src/rankedDailyGame.js:120, 143-144`; `src/leaderboardPage.js:104`.
- **Proposed Improvement:** Fetch `loadLeaderboardPreview()` once per Daily entry / `ruleset` switch / solve submission (suppress redundant calls during `selectGridSize` or duplicate auth/lobby callbacks); keep previous rows visible with `aria-busy="true"` + dimmed opacity while `leaderboardPage.js` loads the switched tab.
- **Why It Improves Experience:** Makes Daily switching and Leaderboard tab browsing instantaneous and flicker-free.
- **Relevant Source Files:** `src/main.js`, `src/rankedDailyGame.js`, `src/leaderboardPage.js`, `styles.css`
- **Exact Implementation Approach:** Track `lastPreviewRuleset` + timestamp/in-flight key in `main.js` (refreshing only on ruleset change, solve result, or manual retry); remove `renderRows([])` at `leaderboardPage.js:104` (only clear/hide if request fails or resolves `0` rows).
- **Expected Outcome:** `1` preview fetch on entering Daily, `0` on grid size switch; zero table height collapse during tab switching on `leaderboard.html`.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Changing Daily grid size `4×4 -> 7×7` triggers `0` `daily_launch_leaderboard` calls; toggling Full Light <-> Half Light on `leaderboard.html` swaps rows seamlessly without jumping footer/height.
- **Verification Method:** Network inspection + visual transition verification in browser.

### `POL-036` — Eliminate cold-load CLS (`> 0.5`), Daily `#daily-size-picker` 50px vertical jump, & Full↔Half Light laptop board shrink jump
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Visual Stability | **Type:** `[Objective Defect]` | **Tier:** `P1` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 01, PASS 05, PASS 11, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `4 / 5 / 5 / 4` ÷ `3 / 2` = `4.45 / 2.60` → **Priority Score: `1.71`**
- **Screen / Component:** Initial paint (`index.html`), `#daily-size-picker`, `.board-frame` height sizing
- **Current Behaviour:** `index.html` hides `#board`, `#play-selectors`, and `#fold-setup` until 36 modules finish (`>0.5` CLS snap); `#daily-size-picker` injects `50px` above `.board-frame` in Daily idle and disappears when clicking `Begin Challenge`, jumping the board up `50px`; `@media (min-width: 821px) and (max-height: 960px)` shrinks `--board-width` ONLY when `[data-fold-layout]` is set (measured in Live Desktop: Full Light `554px`/`582px` vs Half Light `394px`/`523px`), causing a large resize between Daily Half Light lobby and live play or Full ↔ Half switches.
- **Observed Problem:** Layout jumps abruptly on cold load, on Daily game start, and when toggling puzzle styles on laptops.
- **Evidence:** `index.html:82, 147, 159, 220`; `styles.css:1247-1255, 1753-1758`; live Desktop telemetry (`394.34px` Half vs `554px` Full at `1366×768`).
- **Proposed Improvement:** Keep an `aspect-ratio: 1` reserved `.board-placeholder` shell visible at first paint (`opacity: 0` cells / calm board container skeleton); move `#daily-size-picker` **inside** `.daily-overlay` (zero shift when transitioning from lobby to live board!); and harmonize height-aware `--board-width` (`POL-006`) so Full Light & Half Light stay balanced cleanly without jarring jump!
- **Why It Improves Experience:** Gives Darkenn an immediate, rock-steady frame on first load and seamless Daily board reveals.
- **Relevant Source Files:** `index.html`, `styles.css`, `src/ui.js`
- **Exact Implementation Approach:** Give `.board-placeholder` `aspect-ratio: 1` and remove initial `hidden` (toggle cleanly inside `init()` if onboarding starts); relocate `#daily-size-picker` cleanly inside `.daily-overlay-inner` above `.daily-overlay-copy` (check mobile scroll/fit with `POL-008`!); apply unified height-aware `--board-width` on `.board-zone`.
- **Expected Outcome:** Measured desktop/mobile CLS drops near `0.00`; zero vertical snap when pressing `Begin Challenge`.
- **Estimated Effort:** `3` | **Regression Risk:** `2` | **Dependencies:** Coordinate `.daily-overlay` height fit (`POL-008`) & desktop scaling (`POL-006`)
- **Acceptance Criteria:** CLS `< 0.05` on throttled reload; `.board-frame` top coordinate shifts `0px` between Daily lobby and live run.
- **Verification Method:** DevTools Performance CLS metric + live Desktop/Mobile screenshots of Daily lobby (`4×4`–`8×8`).

---

## P2 — Meaningful Craftsmanship, Responsiveness, Microcopy & Invisible Polish

### `POL-037` — Add cohesive exit transitions to `.win-modal`, `#forfeit-modal`, `.ritual-menu-popover`, `#about-darkenn-modal`, & `#fold-tooltip`
- **Status:** `DONE` *(Round 8)*
- **Category:** Motion / Visual Craftsmanship | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 05, PASS 07
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 5 / 5` ÷ `2 / 1` = `4.05 / 1.60` → **Priority Score: `2.53`**
- **Screen / Component:** Modals, Ritual Menu popover, About Darkenn dialog, Fold tooltip
- **Current Behaviour:** Every overlay animates or fades in softly, yet snaps out instantaneously (`0ms`, `[hidden] = true` or `.win-modal` losing transition outside `.is-visible`).
- **Observed Problem:** Creates an abrupt one-sided polish feel ("soft enter, hard pop out").
- **Evidence:** `styles.css:1592-1634, 2121-2157, 2914-2930, 3032-3085`; `src/ritualMenu.js:69-113`; `src/ui.js:409-412, 771-818`.
- **Proposed Improvement:** Declare base exit transitions (`opacity 160ms ease-in, transform 160ms ease-in`) + delayed `visibility 0s linear 160ms` on `.win-modal` / `#forfeit-modal`, and fade out `.ritual-menu-popover` (`140ms`), `#about-darkenn-modal` (`200ms`), and `#fold-tooltip` (`110ms`) before applying `[hidden]` (skipping immediately under `prefers-reduced-motion`).
- **Why It Improves Experience:** Gives every transient layer symmetric, restrained breathability.
- **Relevant Source Files:** `styles.css`, `src/ritualMenu.js`, `src/ui.js`
- **Exact Implementation Approach:** Add `.is-open` / `transitionend` (with timeout fallback) cleanup before setting `[hidden]` cleanly in `ritualMenu.js` & `ui.js`, and move transition property onto base `.win-modal` / `.modal-overlay`.
- **Expected Outcome:** Crisp, instantaneous-feeling yet non-jarring exit fades (`110–180ms`) with zero blocked clicks during close.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Closing modals/menu/tooltip glides smoothly while pointer clicks pass cleanly to the underlying board immediately.
- **Verification Method:** Visual check + rapid open/close interruption test.

### `POL-038` — Keep `.fold-flap` smooth across mid-fold taps/hints/reversals, disable clicking hidden unfolding cells, & restore logical focus
- **Status:** `DONE` *(Round 8)*
- **Category:** Motion / Interaction Safety | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 05, PASS 06, PASS 07
- **Scores (`I/F/C/Conf / E/R`):** `3 / 3 / 5 / 4` ÷ `3 / 2` = `3.60 / 2.60` → **Priority Score: `1.38`**
- **Screen / Component:** Half Light `foldAnimation` & `[data-fold-flap-hidden]`
- **Current Behaviour:** Clicking a tile or pressing Hint within `200ms` of folding snaps `.fold-flap` away (`ui.js:567`); reversing mid-fold restarts from `180deg` instead of current angle; unfolding cells hidden at `opacity: 0` remain clickable (`pointer-events: auto`).
- **Observed Problem:** Fast Half Light play feels choppy when rapid tap+fold overlap; invisible cells can accept stray taps mid-unfold.
- **Evidence:** `src/foldAnimation.js:7-12, 61-75`; `src/ui.js:567`; `styles.css:1537-1539`.
- **Proposed Improvement:** Set `pointer-events: none` on `[data-fold-flap-hidden]`; limit `foldAnimation.cancel()` in `ui.js:567` to `needsRebuild` (not normal stationary taps); when reversing an active fold along the same axis & side, sample normalized `animation.currentTime / 200` and start the reverse keyframes from that interpolated angle.
- **Why It Improves Experience:** Makes rapid consecutive Half Light moves feel fluid and resilient against misclicks during the 200ms flap swing.
- **Relevant Source Files:** `src/foldAnimation.js`, `src/ui.js`, `styles.css`
- **Exact Implementation Approach:** Guard `ui.js:567` on `needsRebuild`; add `pointer-events: none` on `#board > .board-cell[data-fold-flap-hidden]`; add same-axis progress interpolation in `foldAnimation.play`.
- **Expected Outcome:** Taps while folding no longer abort the smooth paper turn; quick fold→unfold reversal smoothly pivots back from current angle.
- **Estimated Effort:** `3` | **Regression Risk:** `2` | **Dependencies:** `POL-028`
- **Acceptance Criteria:** `tests/foldAnimation.test.mjs` passes + rapid fold/unfold/tap sequence shows smooth motion without phantom hidden clicks.
- **Verification Method:** `node --test tests/foldAnimation.test.mjs` + live browser speed-play test.

### `POL-039` — Fix `foldInput.js` mouse edge-exit drop, 44° diagonal swipe tolerance, board-proportional distance, & latched `suppressClick`
- **Status:** `DONE` *(Round 7)*
- **Category:** Interaction / Input Fidelity | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 06, PASS 10, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 4` ÷ `2 / 1` = `3.75 / 1.60` → **Priority Score: `2.34`**
- **Screen / Component:** Half Light board swipe gestures (`src/foldInput.js`)
- **Current Behaviour:** `pointerleave` cancels mouse swipes (`line 43`) and `pointerup` listens only on `#board`; only exact `dx === dy` fails diagonal check (`33×32px` triggers a fold); fixed `32px` distance is ~84% of a mobile 8×8 tile; `suppressClick = true` stays armed even when `axis === null` or when `replaceChildren()` detaches the clicked button.
- **Observed Problem:** Fast desktop mouse drag-swipes outside the board drop silently, near-diagonal drags trigger accidental folds, and aborted swipes can swallow the very next tap!
- **Evidence:** `src/foldInput.js:3, 15-63`; `tests/foldTheNight.test.mjs:29-154`.
- **Proposed Improvement:** Attach active swipe `pointerup`/`pointercancel` on `window` (dropping mouse `pointerleave` cancel); require dominant axis (`maxDist >= minDist * 1.4` and `maxDist >= Math.max(24, boardRect.width * 0.08)` when `board` has width); set `suppressClick = Boolean(axis)` and clear via `requestAnimationFrame` fallback (`cancel()` resets `suppressClick = false`).
- **Why It Improves Experience:** Makes swipe-to-fold reliable on both mouse and small-screen touch without accidental diagonal misfires or eaten taps.
- **Relevant Source Files:** `src/foldInput.js`, `tests/foldTheNight.test.mjs`
- **Exact Implementation Approach:** Track active pointer cleanly with `window` listeners; enforce `1.4` axis ratio in `getFoldSwipeAxis`; clear `suppressClick` in `rAF` + `cancel()`.
- **Expected Outcome:** Off-board mouse releases complete cleanly; near-45° thumb drags never mis-fold; next tap after aborted drag always registers immediately.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Update diagonal test expectation if needed (`tests/foldTheNight.test.mjs:134`)
- **Acceptance Criteria:** `tests/foldTheNight.test.mjs` passes; off-board drag fold succeeds; aborted diagonal drag followed by tap works on tap #1.
- **Verification Method:** `node --test tests/foldTheNight.test.mjs` + Chromium pointer swipe verification.

### `POL-040` — Refine Liquid Light `birth` hold timing, proportional reversal speed, & `64`-bulb brush atlas guard
- **Status:** `DONE` *(Round 8)*
- **Category:** Motion / Performance | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 07, PASS 11
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 4` ÷ `2 / 2` = `3.65 / 2.00` → **Priority Score: `1.82`**
- **Screen / Component:** `src/liquidLight.js`, `src/liquidField.js`, `src/liquidBrush.js`
- **Current Behaviour:** `birth` bulbs finish at `234ms` yet remain locked under `[data-wave]` until `450ms`; rapid tap reversals force `begin: 0` with original `end = 465` ref ms (`418ms` stretched drain); `liquidBrush` allocates a fixed 64-bulb atlas (`8×8` max); zero-delta taps can still trigger `180ms` `WIN_LEAD_MS` delay.
- **Observed Problem:** Slightly sluggish settlement after simple reversals and hidden atlas overflow ceiling.
- **Evidence:** `src/liquidField.js:111, 118-135`; `src/liquidLight.js:114, 166, 175`; `src/liquidBrush.js:17-18, 48, 68`.
- **Proposed Improvement:** Settle slots as soon as all layers in that slot finish (`Math.min(500, slotMaxEnd + 60)`); scale reversal `end` proportionally to active span & remaining delta (`Math.max(120, ... )`); skip creating a `field` or advancing `leadUntil` when `initial` already matches `to` everywhere; flush `liquidBrush` when `points.length >= 64`.
- **Why It Improves Experience:** Snapper response on fast consecutive puzzle solves with future-proof buffer safety.
- **Relevant Source Files:** `src/liquidLight.js`, `src/liquidField.js`, `src/liquidBrush.js`
- **Exact Implementation Approach:** Track `maxEnd` per field / per slot cleanly inside `startField` & `liquidLight.js`, flush in `liquidBrush.draw()` cleanly above `64`.
- **Expected Outcome:** Shorter, natural completion tail on reversals and early `birth` bulbs without breaking any `tests/liquidLight.test.mjs` assertions.
- **Estimated Effort:** `2` | **Regression Risk:** `2` | **Dependencies:** None
- **Acceptance Criteria:** `tests/liquidField.test.mjs` and `tests/liquidLight.test.mjs` pass (all 100-tap stress & reversal tests green).
- **Verification Method:** `node --test tests/liquidField.test.mjs tests/liquidLight.test.mjs`.

### `POL-041` — Add `tabular-nums` everywhere, eliminate `"hint used"` timer column jump, format Win Modal score, & stabilize Daily timer unit switch
- **Status:** `DONE` *(Round 5)*
- **Category:** Typography / Visual Stability | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 02, PASS 03, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 5 / 5` ÷ `2 / 1` = `4.30 / 1.60` → **Priority Score: `2.69`**
- **Screen / Component:** `.stats-card`, `.modal-stat`, `.daily-submit-result`, `.leaderboard-table .grid-cell`, `#fold-puzzle-options`, `#fold-puzzle-range`, `.campaign-progress`
- **Current Behaviour:** Six numeric groups omit `font-variant-numeric: tabular-nums`; adding `<span class="hint-used-label">hint used</span>` inline inside `#timer-value` snaps `.stats-list` column 2 width by `~65px` mid-game; Daily changes `#timer-value` from `00:00` (`mm:ss`) to `12.34s` (`formatTimeMs`) after completion; `#daily-submit-score` prints `1250` unformatted and smaller than Name/Par/Rank.
- **Observed Problem:** Variable digit widths cause numbers to shimmer cleanly while ticking, and `"hint used"` triggers a sudden stats-row width jump.
- **Evidence:** `styles.css:882, 1087, 1145, 1177, 1880, 2248, 2349`; `src/ui.js:674, 699-709, 768`.
- **Proposed Improvement:** Add `font-variant-numeric: tabular-nums` to all six selectors; move `"hint used"` badge to a dedicated `<small>` sub-caption cleanly below or beside `"Timer"` label so numeric `00:00` aligns vertically without shifting; format `#daily-submit-score` with `Intl.NumberFormat("en-US")` and promote its weight/color (`1.08rem`, `#f2dfaa`). (Note: Keep exact `formatTimeMs` on Win Modal & completed Daily attempt for Ranked Daily precision parity — just reserve crisp numeric right-alignment!).
- **Why It Improves Experience:** Creates rock-steady numbers across timers, counters, grids, stage buttons, and leaderboard results.
- **Relevant Source Files:** `styles.css`, `src/ui.js`, `index.html`
- **Exact Implementation Approach:** Add `font-variant-numeric: tabular-nums` rules cleanly; render `.hint-used-label` on `#stats-timer-row` / `<dt>` or inline `display: block; text-align: right; font-size: 0.65rem` so `dd#timer-value` numeric column stays rock solid; format `#daily-submit-score` via `leaderboardNumberFormatter.format(result.score)`.
- **Expected Outcome:** Zero column jump when hitting Hint; crisp comma-formatted ranked scores; aligned tabular counters everywhere.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Clicking Hint leaves `00:00` right edge within `0px`; Win Modal displays `5,771` formatted identically to Leaderboard.
- **Verification Method:** Browser check tapping Hint on Casual & inspecting Daily Win Modal.

### `POL-042` — Align CSS font weights (`500`/`650`/`800`/`900` & Serif `700`) with loaded Google Fonts & add metric-matched `@font-face` fallbacks
- **Status:** `DONE` *(Round 5)*
- **Category:** Typography / CLS Performance | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 03, PASS 11, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 4 / 5` ÷ `2 / 1` = `4.10 / 1.60` → **Priority Score: `2.56`**
- **Screen / Component:** `index.html:34`, `leaderboard.html:13`, `styles.css`
- **Current Behaviour:** `index.html` & `leaderboard.html` only fetch `Cormorant Garamond:wght@400;500;600` (no italic!) and `Inter:wght@400;600;700`, while `styles.css` asks for Inter `500`, `650`, `800` (8 rules), `900` (5 rules), Cormorant `700` (`.leaderboard-info summary`), and Cormorant italic (`"Personal History"`). System Georgia/sans fallback swaps with height/width shift.
- **Observed Problem:** Synthetic browser faux-bold/faux-italic muddies tiny tracked `0.62–0.74rem` UI text and shifts text baselines during initial font swap.
- **Evidence:** `index.html:34`; `leaderboard.html:13`; `styles.css:318, 518, 567, 599, 659, 699, 767, 860, 887, 894, 914, 1221, 1981, 2180, 2293, 2352, 4292`.
- **Proposed Improvement:** Normalize CSS weights strictly to `400`, `600`, `700` (Inter) and `400`, `500`, `600` (Cormorant Garamond), load `Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,500`, and define `size-adjust` / `ascent-override` `@font-face` fallback descriptors for `"Cormorant Fallback"` and `"Inter Fallback"`.
- **Why It Improves Experience:** Eliminates faux-bold smudge and cuts typography swap jitter on first load cleanly with zero dependencies.
- **Relevant Source Files:** `index.html`, `leaderboard.html`, `styles.css`
- **Exact Implementation Approach:** Update `<link>` href on both pages (`ital,wght@0,400;0,500;0,600;1,500`), normalize 16 CSS `font-weight` values, and add `@font-face` metric fallback blocks in `:root` font stack.
- **Expected Outcome:** Zero synthetic bolding/italics; near-invisible font swap transition.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Coordinate font `<link>` with `POL-043` (`auth-callback.html`)
- **Acceptance Criteria:** Inspecting computed fonts confirms all weights resolve cleanly to native WOFF2 faces; throttled Slow 3G load shows minimal text reflow.
- **Verification Method:** DevTools Network WOFF2 check + Slow 3G visual load inspection.

### `POL-043` — Standardize cross-page chrome on `leaderboard.html` and `auth-callback.html` (favicons, fonts, padding, lotus treatment)
- **Status:** `DONE` *(Round 5)*
- **Category:** Cross-Screen Consistency | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 02, PASS 04, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `3 / 2 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.35`**
- **Screen / Component:** `leaderboard.html`, `auth-callback.html`, `styles.css:620-630, 715-726, 4387-4419`
- **Current Behaviour:** `auth-callback.html` lacks fonts, favicon, and footer-padding override (`41px` bottom shift) + relies on `styles.css` (`111 KB`); `leaderboard.html` inherits `41px` bottom padding with no footer, uses `padding: 5px 0` no-op on `.leaderboard-page-lotus`, and paints harsh bright lotus art directly on `#3b4b5b` dark slate.
- **Observed Problem:** Secondary pages look slightly decoupled from `index.html`.
- **Evidence:** `auth-callback.html:1-17`; `leaderboard.html:9, 21, 38`; `styles.css:69, 620, 715, 4387`.
- **Proposed Improvement:** Add `/favicon.ico` + `/favicon-32x32.png` consistently to both pages; remove `padding-bottom: 41px` on both `body.leaderboard-page` and `body.auth-callback-page`; tune `.leaderboard-page-lotus` filter/opacity harmoniously on dark slate (`POL-027` also gives `auth-callback.html` inline tiny style + inline ring SVG!).
- **Why It Improves Experience:** Gives every URL under `darkenn.com` identical typography, browser tab identity, and crisp centering.
- **Relevant Source Files:** `leaderboard.html`, `auth-callback.html`, `styles.css`
- **Exact Implementation Approach:** Copy favicon tags into `leaderboard.html` & `auth-callback.html`; zero out `body.leaderboard-page { padding-bottom: 0; }`; drop redundant padding on `.leaderboard-page-lotus` & refine soft contrast filter.
- **Expected Outcome:** Identical favicons & balanced page centering across all 3 HTML entrypoints.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-027`
- **Acceptance Criteria:** `0` uncentered bottom gaps on `leaderboard.html` & `auth-callback.html`; `/favicon-32x32.png` loaded consistently.
- **Verification Method:** Live browser view of `leaderboard.html` and `auth-callback.html`.

### `POL-044` — Split lightweight `renderTap` / `renderTimer` paths from `renderGame()`, memoize `renderFoldPicker()`, & compute `solveBoard()` lazily on Hint
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / CPU Latency | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 11, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 4 / 5` ÷ `3 / 2` = `4.10 / 2.60` → **Priority Score: `1.58`**
- **Screen / Component:** Tap hot-path (`src/main.js`, `src/ui.js`, `src/solver.js`)
- **Current Behaviour:** Every 1s timer tick calls full `renderStats()` (scanning 300 stages + recreating `<span class="hint-used-label">`); every single tile tap calls `updateSolutionInfo()` running `O(N³)` `solveBoard()` (`~117K` ops on `7×7`, even during onboarding!) despite `solutionMovesElement` fixed to `"—"` (`ui.js:685`), AND calls full `renderGame()` rewriting 17 picker buttons, Google button check, Ritual Menu text, Daily overlay, and all 16–64 board cells (`192` per-cell closures on rebuild).
- **Observed Problem:** Unnecessary main-thread work and GC churn on every click and every second—felt on lower-end Android devices during fast play.
- **Evidence:** `src/main.js:458-548, 599, 740-759, 852`; `src/ui.js:94-697`; `src/solver.js:22-58`.
- **Proposed Improvement:** (a) Compute `solveBoard()` lazily only when user clicks `Hint` (`showHint`), and memoize toggle matrix per `gridSize` in `solver.js`; (b) split `renderTimer(state)` for the 1s interval updating only when formatted string changes; (c) skip rewriting unchanged picker/shell nodes on `renderBoard()` taps and replace up to 192 per-cell listeners with 3 delegated listeners on `#board`.
- **Why It Improves Experience:** Makes every cell tap dramatically leaner (`~0.1ms` main-thread work instead of full GF(2) solve + full shell DOM sweep), maximizing frame budget for Liquid Light on mobile.
- **Relevant Source Files:** `src/main.js`, `src/ui.js`, `src/solver.js`
- **Exact Implementation Approach:** Compute `solutionMoves` inside `showHint()` on demand; add `renderTimer()` helper updating `timerElement` cleanly; track `changedIndices` + previous state cleanly inside `renderBoard` and delegate `#board` `click`/`focusin`/`keydown`.
- **Expected Outcome:** Zero wasted `solveBoard()` runs during Hint-free sessions; cleaner tap frame budget.
- **Estimated Effort:** `3` | **Regression Risk:** `2` | **Dependencies:** Coordinate `#board` delegation with `POL-021`
- **Acceptance Criteria:** Playing a 20-tap `7×7` Casual game calls `solveBoard` `0` times unless Hint is clicked; `node --test` passes identically.
- **Verification Method:** Performance profile comparing tap handler JS duration + full unit suite.

### `POL-045` — Throttle `visibilitychange` Daily/Leaderboard server polling, fix UTC rollover `Date.now()`, & render failed `reconnect()` error cleanly
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Networking Reliability | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 11, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 5` ÷ `2 / 1` = `3.85 / 1.60` → **Priority Score: `2.41`**
- **Screen / Component:** `visibilitychange` handlers (`src/main.js:1179`, `src/rankedDailyGame.js:117-133, 363-386`, `src/leaderboardPage.js:162`)
- **Current Behaviour:** Every tab refocus fires `refresh()` (`daily-ranked` + `leaderboard` network requests) and flashes `"Loading..."` even hours before UTC rollover; `lobby.deadline` uses `performance.now()` (pauses during OS laptop sleep!); failed `reconnect()` resets `reconnecting = false` without calling `render()`, leaving `"Preparing..."` stuck.
- **Observed Problem:** Alt-tabbing back during Google/Twitch setup or between rounds causes jarring loading flickers and stale rollover clocks after laptop sleep.
- **Evidence:** `src/rankedDailyGame.js:117-133, 363-386`; `src/leaderboardPage.js:162-164`; `src/main.js:1179-1181`.
- **Proposed Improvement:** Compute `closesAtEpochMs` via `Date.now() + remaining`; only auto-refresh on `visibilitychange` when `Date.now() >= closesAtEpochMs` or after `>= 60_000` ms staleness cooldown; perform background refreshes silently without flashing `"Loading..."` if valid data is already on screen; call `render()` in the `reconnect()` failure branch.
- **Why It Improves Experience:** Instant tab return with zero wasted server hits or stuck reconnect states after sleep.
- **Relevant Source Files:** `src/rankedDailyGame.js`, `src/leaderboardPage.js`
- **Exact Implementation Approach:** Track `lastFetchedEpoch` and `closesAtEpoch` using `Date.now()` (`Math.max(1000, closesAtEpoch - Date.now())`); ensure silent reload keeps UI interactive unless rollover changed the active date; add `render()` after `message(...)` on line 384 of `rankedDailyGame.js`.
- **Expected Outcome:** Alt-tabbing within 60s never flickers `"Loading rankings."` or Daily lobby CTAs; failed reconnect clears spinner cleanly.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `tests/rankedDaily.test.mjs` passes (including rollover tests) + switching tabs after 5s makes 0 duplicate HTTP calls.
- **Verification Method:** `node --test tests/rankedDaily.test.mjs` + Chrome DevTools Network tab alt-tab test.

### `POL-046` — Defer `esm.sh` Supabase load for sessionless Casual visitors, guard GSI during onboarding, & reset `googleIdentity.js` error latch
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Auth Resilience | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 11, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 4 / 4` ÷ `2 / 2` = `3.90 / 2.00` → **Priority Score: `1.95`**
- **Screen / Component:** `src/authSession.js`, `src/googleIdentity.js`, `src/main.js:483-529`
- **Current Behaviour:** Casual first-time visitors unconditionally import `https://esm.sh/@supabase/supabase-js@2.108.1?bundle` (`~150 KB`) even with no auth key in `localStorage` or `?code=` in URL; `syncGoogleSignInButton()` loads `accounts.google.com/gsi/client` while `#daily-overlay` is `hidden` during onboarding (`0px` measure -> fallback `220px`) and tears down the iframe whenever grid size/ruleset changes; failed `<script>` load in `googleIdentity.js` permanently latches `scriptLoadPromise`.
- **Observed Problem:** Slows Casual cold load with unnecessary third-party CDN script and breaks Google Sign-In permanently after a single transient network blip.
- **Evidence:** `src/main.js:483, 487-529, 1245`; `src/authSession.js:37-39, 155-186`; `src/googleIdentity.js:34-61`.
- **Proposed Improvement:** If `!hasOAuthResponse` and no stored `darkenn:auth:v1` token (and not currently in Daily mode), fast-path `authSession.initialize()` synchronously to `"signed-out"` and initialize the remote client lazily when entering Daily; return early in `syncGoogleSignInButton()` during onboarding and exclude `ruleset`/`gridSize` from `googleButtonRenderKey`; reset `scriptLoadPromise = null` inside `<script>` `onerror` in `googleIdentity.js`.
- **Why It Improves Experience:** Faster first interactive paint for Casual visitors and seamless recovery if GSI fails transiently.
- **Relevant Source Files:** `src/authSession.js`, `src/googleIdentity.js`, `src/main.js`
- **Exact Implementation Approach:** Add fast local-session check before dynamic CDN import inside `authSession.js` (still reading stored session cleanly if present so returning signed-in users update `#ritual-account-status` accurately!); guard `syncGoogleSignInButton()` on `!onboardingActive` and strip `ruleset`/`gridSize` from key; clear `scriptLoadPromise = null` in `onerror`.
- **Expected Outcome:** Casual new visitors download `0` bytes from `esm.sh` or `accounts.google.com`; returning users stay signed in seamlessly.
- **Estimated Effort:** `2` | **Regression Risk:** `2` | **Dependencies:** Check `tests/authSession.test.mjs`
- **Acceptance Criteria:** `node --test tests/authSession.test.mjs` passes; clean browser Casual load shows 0 third-party auth JS fetches until entering Daily.
- **Verification Method:** Unit tests + clean profile Network tab verification.

### `POL-047` — Upgrade all sub-44px interactive controls (`32–42px`) & preserve `>= 44px` tap usability on `7×7` / `8×8` mobile boards
- **Status:** `DONE` *(Round 11)*
- **Category:** Mobile / Accessibility Hit Targets | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 11`
- **Relevant Passing Audits:** PASS 02, PASS 10, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `4 / 4 / 4 / 5` ÷ `2 / 1` = `4.20 / 1.60` → **Priority Score: `2.63`**
- **Screen / Component:** `.onboarding-skip`, `.about-darkenn-close`, `.leaderboard-info summary`, `.ritual-menu-action`, `.daily-start-btn`, `.daily-provider-btn`, `.leaderboard-trigger/back-link`, `.fold-picker-pages .option-button`, `#fold-size-options`, `.onboarding-replay-button`, small mobile `7×7`/`8×8` cells
- **Current Behaviour:** Live mobile measurements recorded 11 distinct UI buttons below WCAG 2.2 AA `44×44px` (`32×32px` to `42px` tall) plus `7×7` cells at `37.3px` (`320px`) / `43.0px` (`360px`) and `8×8` cells at `32.6px` (`320px`) / `41.4px` (`390px`), plus `34.4px` wide `#fold-size-options` buttons on `821–1120px` tablets.
- **Observed Problem:** Small close/info/menu/retry buttons & tight grid cells increase mis-taps on phones and tablets.
- **Evidence:** Live Mobile browser audit exact DOM pixel measurements across `320×568`, `360×800`, `390×844`, `768×1024`, `844×390`, `1024×768`; `styles.css`.
- **Proposed Improvement:** Enforce `min-width: 44px; min-height: 44px;` across all icon buttons, menu items, start/try-again/provider buttons, leaderboard links, and stage pagers; let tablet `#fold-size-options` wrap nicely (`repeat(auto-fit, minmax(46px, 1fr))` or `3 + 2`) so 5 grid buttons aren't squished to `34px`; trim outer `.board-frame` padding (`14px -> 8px` and `.app-shell` horizontal padding `20px -> 12px` at `<= 400px`) on `7×7`/`8×8` to maximize mobile cell size cleanly (~`+3–4px` per cell!).
- **Why It Improves Experience:** Dramatically lowers mis-tap errors on phones, tablets, and close buttons without hurting desktop proportions.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Add consistent `min-height: 44px` (`min-width: 44px` on square icon targets via invisible `::before` hit area where smaller visual glyph is desired, e.g. `36px` visual close button inside `44×44px` hit box), adjust `@media (max-width: 420px)` `.app-shell` / `.board-frame` padding & cell gap on `>= 7` grids (`--grid-size`), and widen `#fold-size-options` `min` track width.
- **Expected Outcome:** Zero sub-44px UI controls anywhere; larger, easier-to-tap cells on `360px` & `390px` phones.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Check landscape breakpoint (`POL-006`)
- **Acceptance Criteria:** Automated bounding-box script across `320px–1024px` shows all interactive non-grid controls `>= 44×44px` hit box.
- **Verification Method:** Live Mobile browser bounding-box verification at `320×568`, `360×800`, `390×844`, `821×900`.

### `POL-048` — Remove unnecessary `backdrop-filter` cost on opaque cards, fix `body.is-about-open` scroll lock (`html`), & unify Daily overlay button shapes
- **Status:** `DONE` *(Round 11)*
- **Category:** Performance / Mobile Polish | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 11`
- **Relevant Passing Audits:** PASS 01, PASS 11, PASS 12, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 4` ÷ `2 / 1` = `3.65 / 1.60` → **Priority Score: `2.28`**
- **Screen / Component:** `.panel-card`, `.info-card`, `html` (`is-about-open`), `.daily-overlay` buttons
- **Current Behaviour:** `.panel-card` / `.info-card` set `backdrop-filter: blur(12px)` above `body::after` even though cards are `~88–92%` opaque; `body.is-about-open { overflow: hidden }` doesn't lock scrolling because `html` is the scroll container (`overflow-x: hidden` at `L61`); Daily mixes 5 button radii (`999px`, `13px`, `12px`, `10px`, `4px`).
- **Observed Problem:** Background page still scrolls behind About Darkenn on long pages, mobile GPU spends cycles blurring opaque cards every second tick, and Daily CTA radii clash subtly.
- **Evidence:** `styles.css:59-80, 349, 585, 756, 983, 4217, 4336`; `src/googleIdentity.js:91`.
- **Proposed Improvement:** Move scroll lock to `html:has(body.is-about-open)` (and `documentElement.classList.toggle`); drop `backdrop-filter: blur(12px)` from `.info-card` / `.panel-card` (compensate slightly with crisp opaque `rgba(251, 247, 239, 0.94)`) and from mobile cards; harmonize `.daily-start-btn`, `.daily-provider-btn`, and Google `shape: "rectangular"` (`googleIdentity.js:91`) cleanly on `--radius-sm` / `10px`.
- **Why It Improves Experience:** Fixes background scroll bleed behind modals, speeds up mobile paint/compositing, and gives Daily buttons harmonious edge geometry.
- **Relevant Source Files:** `styles.css`, `src/ritualMenu.js`, `src/googleIdentity.js`
- **Exact Implementation Approach:** Add `document.documentElement.classList.toggle("is-about-open", ...)` paired with `html.is-about-open, body.is-about-open { overflow: hidden; }`; remove `backdrop-filter` on `.panel-card`/`.info-card`; update `googleIdentity.js` `shape: "rectangular"` + align radii in `styles.css`.
- **Expected Outcome:** Locked background when About modal is open; cohesive rectangular Daily buttons; leaner compositor passes.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Wheel/touch scroll outside About modal dialog does not scroll `<html>`; Daily auth/start buttons share coherent corner radii.
- **Verification Method:** Browser wheel-scroll test while About modal open + Google/Twitch visual layout check.

### `POL-049` — Surface subtle Half Light stage context (`Stage 1 · First Fold`), proactive `12`-clear unlock cue, & lock icons on locked grids/stages
- **Status:** `DONE` *(Round 9; visible `#campaign-stage-title` stage subtitle removed on `fix/polish-feedback` per owner preference, keeping unlock milestone cues and locked grid icons)*
- **Category:** Onboarding & Discoverability | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 9`
- **Relevant Passing Audits:** PASS 01, PASS 08, PASS 09, PASS 14
- **Scores (`I/F/C/Conf / E/R`):** `4 / 4 / 4 / 4` ÷ `2 / 1` = `4.00 / 1.60` → **Priority Score: `2.50`**
- **Screen / Component:** Casual Puzzle Setup card (`#fold-setup`), Stage/Size pickers, optional subtle board header meta
- **Current Behaviour:** `CHAPTER` (`fold-01`..`fold-12`) titles/instructions (`"First Fold"`, `"Paper Edge"`, `"Fold a side along the crease..."`) never render visibly; `#campaign-progress` reads `"0 of 60 cleared"` leaving players thinking all 60 stages are needed to unlock the next size unless they happen to click a dashed locked size button; `59` locked stage pills look faint with zero subtle lock/order indicator.
- **Observed Problem:** Half Light loses rich authored context & clear milestone feedback, making early stage discovery unnecessarily opaque.
- **Evidence:** `src/foldGame.js:14-39, 56`; `src/ui.js:340-368`; `index.html:166-169`; Live Desktop UX finding on clicking locked `5×5`/`7×7` without active indicator.
- **Proposed Improvement:** Show the current active stage & size concisely in a quiet subtle line (e.g. `#campaign-stage-title` inside `#fold-setup` card: `4×4 · Stage 2 — Paper Edge` plus optional whisper prompt on Half Light stages 1–12 when `.instruction` exists); display `"12 clears open 4×4 · 0/60 cleared"` cleanly in `#campaign-progress` when next size is locked; add a tiny subtle lock corner mark (`aria-hidden`) on locked grid size buttons (`.is-locked`). When inspecting another grid tab in `#fold-size-options`, show a subtle `"Return to <Active Size>"` link or ring active stage's grid button cleanly so players don't get confused when `5×5` shows unpressed buttons!
- **Why It Improves Experience:** Gives clear milestone motivation (`12 clears` -> next grid!) and brings authored Half Light puzzle titles gracefully into the player's peripheral view without cluttering the board.
- **Relevant Source Files:** `src/ui.js`, `styles.css`, `index.html`
- **Exact Implementation Approach:** Add subtle `#campaign-progress` phrasing noting next size unlock count when next size is `!nextUnlocked` (`0/60 cleared · 12 opens 5×5`); display active stage title subtly inside `#fold-setup` heading row (`#fold-stage-caption`); distinguish "viewed grid" vs "currently playing grid" dot/outline in `#fold-size-options` (`is-playing` vs `is-selected`).
- **Expected Outcome:** Players know at a glance what stage they're playing, what unlocks the next grid, and which grid has the live board on `#board`.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Respect PASS 16 minimalism (keep inside existing `#fold-setup` card — no new banners!)
- **Acceptance Criteria:** Casual Stage 1/2 shows subtle milestone `"0 of 60 cleared · 12 unlocks 4×4"` and distinguishes inspected size from live playing size cleanly.
- **Verification Method:** Browser inspection across `3×3` Full Light Stage 1 and `4×4` Half Light Stage 2.

### `POL-050` — Polish First Light completion rhythm (`500ms` all-dark celebration pause + sound), visible `"Skip"` button, wrong-tap recovery, & synced `4s` animations
- **Status:** `DONE` *(Round 9)*
- **Category:** Onboarding / Emotional Game Feel | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 9`
- **Relevant Passing Audits:** PASS 01, PASS 07, PASS 08, PASS 09, PASS 14
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 5 / 4` ÷ `2 / 1` = `3.95 / 1.60` → **Priority Score: `2.47`**
- **Screen / Component:** First Light tutorial (`src/onboarding.js`, `styles.css:3210-3911`)
- **Current Behaviour:** Third tutorial tap wipes the board on the same tick into `"You're ready."` with zero all-dark pause or `solved` sound; `.onboarding-skip` shows a `32×32px` bare `"×"` with no visible `"Skip"` cue; an off-target click overwrites `Before → After` forever on that step; `.is-teach-neighbor` (`2.2s`) & `.teach-plus` drift against `.tutorial-preview` (`4.0s`) and collide with WAAPI `bounceTutorialCells`.
- **Observed Problem:** Ending a tutorial feels anticlimactic, `"×"` feels ambiguous, and subtle visual jitter occurs between concurrent CSS & WAAPI animations.
- **Evidence:** `src/onboarding.js:106-110, 252, 274, 355-369, 463-502`; `styles.css:3397-3831`.
- **Proposed Improvement:** On final step solve, paint the dark 3×3 board + play `playSound("solved")` + wait `~500ms` (0ms if reduced motion) before sliding cleanly to `"You're ready."`; turn `.onboarding-skip` into a calm `"Skip"` text pill (`44×44px` hit box); keep `Before → After` guide intact while temporarily toasting/highlighting `"Tap the highlighted light"` for wrong clicks; align `.is-teach-neighbor` to `4.0s` (`--preview-cycle`), drop redundant `.teach-plus`, and bounce inner child or stagger past `300ms`. Clear timers cleanly in `exit()`.
- **Why It Improves Experience:** Gives every new player a rewarding closing beat on their first solved board and removes subtle intro confusion/jitter.
- **Relevant Source Files:** `src/onboarding.js`, `styles.css`
- **Exact Implementation Approach:** Update `handleTutorialClick()` completion timeout (tracked and cleared inside `exit()`); change `.onboarding-skip` text to `"Skip"` (`min-height: 44px; padding: 0 14px`); add dedicated error helper line in tutorial rather than replacing `.tutorial-phases`; unify `--preview-cycle: 4s` across CSS keyframes and remove `teach-plus` duplication.
- **Expected Outcome:** Memorable, smooth 3-step onboarding ending on an audible/visual dark beat; crystal-clear `"Skip"` exit; non-destructive wrong-tap cue.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-031` (reduced motion)
- **Acceptance Criteria:** Completing Step 3 lets user see the dark board + chime before `"You're ready."`; wrong tap keeps `Before → After` intact.
- **Verification Method:** Live Desktop & Mobile First Light playthrough from start to `"Start Darkenn"`.

### `POL-051` — Keep mobile First Light guide & step cue visible alongside board and hide redundant empty `.stats-card` during mobile onboarding
- **Status:** `DONE` *(Round 11)*
- **Category:** Mobile UX / First Impressions | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 11`
- **Relevant Passing Audits:** PASS 01, PASS 09, PASS 10
- **Scores (`I/F/C/Conf / E/R`):** `4 / 3 / 4 / 4` ÷ `2 / 2` = `3.75 / 2.00` → **Priority Score: `1.88`**
- **Screen / Component:** Mobile First Light onboarding (`<= 820px`) & desktop idle controls
- **Current Behaviour:** On `<= 820px`, `#first-light-guide` (with Before/After cards) sits below `.board-zone`, `.first-light-label small` (`"Four neighbors flip."`) is `display: none`, and an empty `0/60` Stats card renders below; meanwhile on desktop during onboarding, disabled `Controls` (`Next Stage`, `Reset`, `Hint`) sit visibly next to the tutorial.
- **Observed Problem:** Mobile first-time visitors cannot see the step checklist & Before/After reference while looking at the tutorial board on `320×568` and `768×1024`, and desktop visitors see noisy disabled buttons in their first 5 seconds.
- **Evidence:** `styles.css:2533-2550, 3336-3356`; `src/main.js:476-481`; Live Mobile audit (`320×568` `Before/After` sits at `y=587..697` below `568px` fold).
- **Proposed Improvement:** Add a `body[data-onboarding="active"]` (or class) hook cleanly while First Light runs: hide `.stats-card` & `.actions-card` during onboarding so the tutorial board + `#first-light-guide` get full serene focus; on `<= 820px`, place a compact `#first-light-guide` **summary/Before-After** cleanly or tuck `#first-light-guide` smoothly directly under `.hero` / keep `Before -> After` above `568px` fold when `onboarding.isActive()`!
- **Why It Improves Experience:** Immediately upgrades the critical first 30 seconds on both mobile and desktop by removing irrelevant empty Stats / disabled Next Stage noise.
- **Relevant Source Files:** `src/main.js`, `styles.css`, `index.html`
- **Exact Implementation Approach:** Toggle `document.body.dataset.onboarding = onboardingActive ? "active" : "idle"` in `main.js:458`; hide `.info-panel` cleanly when `data-onboarding="active"`; center `.game-layout` cleanly (`grid-template-columns: ...` or keep balanced grid column track) and unhide compact 1-line `.first-light-label small` on `<= 820px`.
- **Expected Outcome:** First-run screen shows only Hero, First Light guide/Before-After, and the interactive 3×3 board.
- **Estimated Effort:** `2` | **Regression Risk:** `2` | **Dependencies:** None
- **Acceptance Criteria:** At `320×568` & `1366×768` during First Light, zero empty `0/60` stats or disabled `Next Stage` cards appear; exiting smoothly reveals Campaign Setup + Controls + Stats.
- **Verification Method:** Fresh-profile screenshot at `320×568`, `390×844`, `1366×768`.

### `POL-052` — Touch ergonomics sweep: wrap hover states in `@media (hover: hover)`, add `touch-action: manipulation` + `user-select: none` across all buttons/cells, & fix mobile menu scroll detachment
- **Status:** `DONE` *(Round 11)*
- **Category:** Mobile / Interaction Feel | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 11`
- **Relevant Passing Audits:** PASS 06, PASS 10
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 4 / 5` ÷ `2 / 1` = `4.10 / 1.60` → **Priority Score: `2.56`**
- **Screen / Component:** All interactive buttons, Full Light `.board-cell`, mobile `.ritual-menu-popover`
- **Current Behaviour:** Sticky hover lifts/tints stay stuck on tapped tiles & buttons on iOS/Android; Full Light `.board-cell` & action buttons lack `touch-action: manipulation; user-select: none;` (allowing double-click text selection Highlights across labels); at `<= 560px`, `.corner-tools` is `position: absolute` while `.ritual-menu-popover` becomes `position: fixed`, detaching vertically when scrolled.
- **Observed Problem:** Tapping rapidly on mobile creates sticky lift states, accidental blue text selections, and detached popovers.
- **Evidence:** `styles.css:607, 983-1048, 1305-1347, 2840-2848, 3169-3173`.
- **Proposed Improvement:** Wrap `:hover` transforms/shadows across buttons & `.board-cell` inside `@media (hover: hover)`; add `touch-action: manipulation; user-select: none;` on `.board-grid`, `.board-cell`, `button`, `.leaderboard-trigger`, `.leaderboard-back-link`; keep `.ritual-menu-popover` anchored `position: absolute` inside `.ritual-menu` (just clamping `max-width: calc(100vw - 24px)`).
- **Why It Improves Experience:** Makes mobile tapping clean, crisp, and immune to double-tap text selection or scrolled menu drift.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Move button/cell `:hover` visual lifts into `@media (hover: hover) { ... }`; add shared `touch-action: manipulation; user-select: none` rule; replace `position: fixed` override on mobile `.ritual-menu-popover` (`L3170`).
- **Expected Outcome:** Zero sticky hover states on touch; menu stays glued to trigger even after scrolling; zero text-selection flashes on fast taps.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Simulated touch taps release press styling immediately; fast double taps never highlight adjacent labels.
- **Verification Method:** Mobile emulation click/tap checks + CSS `@media (hover: hover)` verification.

### `POL-053` — Audio refinement: capture-phase warmup, audio pool eliminating `cloneNode()` first-tap lag, fold-to-win sync, quiet fold audio cue, & `#sound-toggle` `aria-pressed`
- **Status:** `DONE` *(Round 9)*
- **Category:** Audio / Tactile Micro-Feedback | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 9`
- **Relevant Passing Audits:** PASS 06, PASS 08, PASS 11, PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 4` ÷ `2 / 2` = `3.65 / 2.00` → **Priority Score: `1.82`**
- **Screen / Component:** `src/sound.js`, `src/main.js:591, 603, 635, 1193-1207, 1249`, `#sound-toggle`
- **Current Behaviour:** `initSounds` uses bubble-phase `click` (runs *after* tap #1 plays!); `playSound("tile")` allocates `cloneNode()` on every tap; winning via tap plays `tile` and `solved` simultaneously at `t=0`, while winning via fold plays `solved` at `t=0` before the `200ms` unfold finishes; folding/unfolding itself makes zero sound; `playSound("start")` fires on Daily `"Back to Game"` exit instead of Daily reveal; `#sound-toggle` lacks `aria-pressed` / hover `title`.
- **Observed Problem:** Audio timing slightly misaligns with visual fold wins and first-tap audio can stutter on iOS/Android Safari/Chromium.
- **Evidence:** `src/sound.js:12-76`; `src/main.js:591, 603, 635, 971, 1203-1207, 1249`; `index.html:579`.
- **Proposed Improvement:** Attach `initSounds` with `{ capture: true, once: true }` on `pointerdown`/`keydown`; use a pre-warmed 4-slot `<audio>` ring buffer (or decode-once Web Audio `AudioBuffer` with HTMLAudio fallback) for zero-allocation rapid taps; fire `solved` chime cleanly at fold-completion (`foldMotion` `.then` / `140ms` post-unfold); fire `start` softly on Daily board reveal rather than on exiting Daily Win Modal; add subtle ultra-soft tactile paper cue (or soft pitch-shifted click) on folds if verified tasteful; add `aria-pressed` + `title` on `#sound-toggle`.
- **Why It Improves Experience:** Unifies eye, hand, and ear feedback cleanly across every move and completion.
- **Relevant Source Files:** `src/sound.js`, `src/main.js`, `index.html`
- **Exact Implementation Approach:** Add capture listeners + tiny circular `Audio` pool (`POOL_SIZE = 4`); chain fold-to-win `playSound("solved")` cleanly when not reduced-motion (keeping game state update immediate — audio purely decorative!); add `aria-pressed` & `title` in `_updateSoundToggleUI`. (Keep subtle optional fold sound behind existing audio assets or gentle filtered Web Audio gain envelope — zero extra asset file needed!).
- **Expected Outcome:** Zero first-tap lag; crisp fold-win audio timing; clear screen-reader toggle state on `#sound-toggle`.
- **Estimated Effort:** `2` | **Regression Risk:** `2` | **Dependencies:** None
- **Acceptance Criteria:** Clicking sound button updates `aria-pressed` & `title`; rapid 8-tap burst produces clean overlapping sound without dropped notes or DOM audio element leaks.
- **Verification Method:** Browser audio & `aria-pressed` inspection + solve via final unfold check.

### `POL-054` — Scale `is-on` glow radius by `--grid-size`, trim `88px` halo shadows on tablets, keep `is-hinted` border `1px`, & distinguish `.is-hinted:focus-visible`
- **Status:** `DONE` *(Round 6)*
- **Category:** Game Board Visual Craft | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 6`
- **Relevant Passing Audits:** PASS 02, PASS 04, PASS 05, PASS 11
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 5 / 4` ÷ `2 / 1` = `4.15 / 1.60` → **Priority Score: `2.56`**
- **Screen / Component:** `.board-cell.is-on::before`, `.fold-stack.is-on`, `.fold-bulb[data-lit="true"]`, `.board-cell.is-hinted`
- **Current Behaviour:** `.board-cell.is-on::before` uses fixed `20px/50px/88px` box-shadows on both `3×3` (`184px` cells) and `8×8` (`38px` cells), bleeding warm wash across dark neighbor tiles on large boards; `<= 820px` tablets still composite heavy 7-shadow stacks trimmed only at `<= 560px`; partial-lit `.fold-stack` lights up the entire square rim equally; `.board-cell.is-hinted` switches border `1px -> 2px`, shifting bulb geometry `1px`, while `:focus-visible` uses matching violet.
- **Observed Problem:** `7×7`–`8×8` grids & Half Light partially lit stacks feel slightly over-saturated/muddy compared to crisp `3×3`/`4×4`, and hints nudge the cell interior `1px`.
- **Evidence:** `styles.css:1305-1417, 1486-1518, 1706-1736, 2723-2731`; `src/ui.js:618`.
- **Proposed Improvement:** Scale `.board-cell.is-on::before` glow spread inversely with `--grid-size` (`calc(96px / var(--grid-size))` / `calc(180px / var(--grid-size))`); soften `.fold-stack.is-on` outer cell wash slightly vs Full Light so stacked `fold-bulb` lights stay distinct; raise `88px` shadow trim from `<= 560px` to `<= 820px`; keep `.board-cell.is-hinted` `border-width: 1px` using inset outline/glow; apply `--amber-soft` outer focus ring on `.is-hinted:focus-visible`.
- **Why It Improves Experience:** Gives `7×7` and `8×8` Half Light boards crisp optical contrast between lit bulbs and dark neighbors and eliminates `1px` hint-activation shift.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Parameterize `.board-cell.is-on::before` shadows with `--grid-size` CSS calc; adjust `2723` media query; adjust `1723` `.is-hinted` border-width + focus ring.
- **Expected Outcome:** Sharper visual separation on dense `7×7` & `8×8` boards; zero `1px` geometry shift when pressing `Hint`.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Comparing `8×8` Half Light before/after shows darker off-cells adjacent to lit bulbs; pressing `Hint` shifts bulb bbox by `0.0px`.
- **Verification Method:** Visual screenshot comparison of `7×7` Full Light & `8×8` Half Light + bounding-box check on Hint toggle.

### `POL-055` — Suppress hover lifts on locked/disabled `.option-button` & `.ritual-menu-action`, lock board cells during win bloom, & support touch fold tooltips cleanly
- **Status:** `DONE` *(Round 7)*
- **Category:** Interaction Feedback | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 05, PASS 06, PASS 09
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 5` ÷ `2 / 1` = `3.85 / 1.60` → **Priority Score: `2.41`**
- **Screen / Component:** `.option-button` (`:disabled`, `.is-active`, `.is-locked`), `.ritual-menu-action.is-disabled`, solved `.board-cell`, touch `#fold-tooltip`
- **Current Behaviour:** Hovering `.option-button.is-active` washes out its sage badge in white cream; locked sizes/stages (`is-locked` / `disabled`) and `.ritual-menu-action.is-disabled` still trigger hover lift/highlight; solved board cells remain pointer-cursor + hover-active during the ~680ms ink bloom; `showFoldTooltip` ignores touch completely (`event.pointerType !== "touch"`), hiding fold labels (`Fold top side` / `Unfold left first`) on touch phones.
- **Observed Problem:** Gives false interactive affordances on locked/completed items while starving phone players of fold labels.
- **Evidence:** `src/ui.js:416, 453, 517, 630`; `styles.css:1026-1048, 1099-1195, 2958`.
- **Proposed Improvement:** Guard `.option-button:hover` with `:enabled:not(.is-active):not(.is-locked)` (give `.is-active:hover` a restrained subtle edge shadow); disable hover tint on `.ritual-menu-action.is-disabled`; disable `.board-cell` pointer hover/click as soon as board is solved (`data-solved="true"` on `#board`); on touch, show `#fold-tooltip` cleanly for `~1800ms` when tapping an unavailable `aria-disabled` fold button (and briefly on touch-fold activation if helpful, fading out automatically!).
- **Why It Improves Experience:** Every button behaves strictly in proportion to its true state on both desktop and phone.
- **Relevant Source Files:** `styles.css`, `src/ui.js`
- **Exact Implementation Approach:** Tighten hover pseudo-classes in `styles.css`; toggle `#board[data-solved="true"] { pointer-events: none; }` (`cursor: default`) in `ui.js`; allow `showFoldTooltip(button, { autoHideMs: 1600 })` when touch taps an unavailable fold button!
- **Expected Outcome:** Zero sticky hover/washout on active/locked buttons; immediate calm feedback if a mobile user taps a folded-opposite dot button (`Unfold left first`).
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-011`
- **Acceptance Criteria:** Hovering locked stage/size shows no lift; tapping disabled Right button on folded phone shows `"Unfold left first"` tooltip for `~1.6s`.
- **Verification Method:** Browser mouse hover + touch tap checks on desktop and `390×844` mobile.

### `POL-056` — Unify UI icons onto `1.2px`-stroke inline `<svg class="outline-icon">` & fix `.leaderboard-title-icon` stroke inflation + equator gap
- **Status:** `DONE` *(Round 6; `.controls-icon` CSS heading mark restored on `fix/polish-feedback` per owner preference)*
- **Category:** Visual Craft / Iconography | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 6`
- **Relevant Passing Audits:** PASS 02, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `2 / 5 / 5 / 5` ÷ `2 / 1` = `3.95 / 1.60` → **Priority Score: `2.47`**
- **Screen / Component:** `.controls-icon`, `.button-icon` (`+`, `↺`, `?`), `#about-darkenn-close`, `#onboarding-skip`, `#leaderboard-scoring-info`, `.leaderboard-title-icon`
- **Current Behaviour:** `.controls-icon` uses blurry radial gradients (`2px` dots + `1px` rules) right above `.stats-card`'s crisp `1.2px` vector SVG; action buttons wrap variable-metric Unicode glyphs (`+`, `↺`, `?`) inside `1px` circles (`+` stays on `Next Stage` & `Forfeit Daily`!); `.leaderboard-title-icon` scales `20×20` stroke `1.2` up `2.3×` -> `2.76px` thickness, while `M1 10h18` falls `0.3` SVG units shy of `r="9.3"`.
- **Observed Problem:** Mixed raster/CSS-gradient/font-glyph icons introduce subtle optical mis-centering (`+` / `↺` / `i` / `×`) and inconsistent stroke weights.
- **Evidence:** `styles.css:422-446, 742-746, 1050-1060`; `index.html:269-307, 500`; `leaderboard.html:40-44`.
- **Proposed Improvement:** Replace `.controls-icon` and Unicode action glyphs (`+`, `↺`, `?`, `×`, `i`) with precision-centered inline `<svg class="outline-icon">` paths; hide the `+` badge (or swap to subtle right-arrow / flag icon) when `New Puzzle` relabels to `Next Stage` or `Forfeit Daily`; add `vector-effect="non-scaling-stroke"` (tuned `stroke-width: 1.5`) and `M0.7 10h18.6` on `.leaderboard-title-icon`.
- **Why It Improves Experience:** Gives every icon across all panels, buttons, modals, and headers crisp, geometric watchmaker consistency.
- **Relevant Source Files:** `index.html`, `leaderboard.html`, `styles.css`, `src/ui.js`
- **Exact Implementation Approach:** Replace CSS `.controls-icon::before` & Unicode glyphs with clean 20×20 SVG primitives; swap `.button-icon` SVG cleanly or hide `.button-icon` during `Forfeit Daily` / update to sleek right arrow for `Next Stage` inside `renderDailyActionStates`.
- **Expected Outcome:** Dead-center icons with uniform stroke weight everywhere; `Next Stage` and `Forfeit Daily` no longer show a misleading `+`.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Visual zoom confirms exact optical centering of `×`, `i`, `Controls` sliders, `+`, `↺`, `?`, and globe equator seam.
- **Verification Method:** High-DPI browser inspection of `.actions-card`, `.quick-actions`, `leaderboard.html`, and `#about-darkenn-modal`.

### `POL-057` — Microscopic optical fixes: `.hero-ornament` proportional offset, `.about-darkenn-lotus` `contain` + bottom padding, sticky close inset, & integer `2px` menu bars
- **Status:** `DONE` *(Round 5)*
- **Category:** Pixel-Level Refinement | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 02, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `2 / 4 / 5 / 5` ÷ `1 / 1` → **Priority Score: `3.70`**
- **Screen / Component:** `.hero-ornament`, `.about-darkenn-dialog`, `.about-darkenn-lotus`, `.about-darkenn-close`, `.ritual-menu-button`, `.board-frame`
- **Current Behaviour:** `.hero-ornament` applies hardcoded `+ 5px` offset regardless of mobile/desktop font size; `.about-darkenn-lotus` scales an already-cropped lotus `230% auto` slicing off outer petals and sits at `padding-bottom: 0` flush on dialog edge (observed partially clipped in Live Desktop audit); `.about-darkenn-close` (`top: 0`) sits flush against top scroll edge and mismatches mobile padding; `.ritual-menu-button span` uses `height: 1.5px` + `5.5px` half-pixel shifts; `.board-frame` `20px` outer + `20px` pad + `10px` cell breaks corner concentricity and casts warm brown shadow on cool Daily slate.
- **Observed Problem:** Numerous 1–3px optical rough spots visible on careful close-up inspection.
- **Evidence:** `styles.css:280-292, 1229-1245, 2709, 2863-2896, 3055, 3064-3081, 3152-3178`; Live Desktop check (`about-darkenn-lotus` clipped at bottom edge).
- **Proposed Improvement:** Use proportional `--title-fs` factor on `.hero-ornament`; set `.about-darkenn-lotus { background-size: contain; }` with `padding-bottom: clamp(22px, 4vw, 34px)` on `.about-darkenn-dialog`; inset `.about-darkenn-close` via `top: 12px`; switch `.ritual-menu-button span` to crisp integer `2px` (`translateY(±6px)`); align `.board-frame` concentric radius (`22px / 14px pad -> 10px`) + `var(--daily-shadow)` on Daily `.board-frame`.
- **Why It Improves Experience:** Polishes those tiny 1–3px craftsmanship details designers immediately notice.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Apply the 5 clean CSS edits directly in `styles.css`.
- **Expected Outcome:** Crisp 2px hamburger bars at 1× DPR, uncropped About lotus with breathing space, concentric `.board-frame`, centered hero ring.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Inspecting About modal shows complete lotus petals cleanly above bottom border; `.ritual-menu-button` bars show equal rendered thickness.
- **Verification Method:** Browser inspection at `1×` DPR (`1366×768`) and `390×844` mobile.

### `POL-058` — Consolidate micro-type scale & tracking tokens, sync `200ms` slider color/theme transitions, & compensate heavy uppercase tracking center-offset
- **Status:** `DONE` *(Round 5)*
- **Category:** Design System / Typography & Theme Transition | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 5`
- **Relevant Passing Audits:** PASS 02, PASS 03, PASS 07, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 5 / 4` ÷ `2 / 1` = `3.85 / 1.60` → **Priority Score: `2.41`**
- **Screen / Component:** Global micro-copy, `.lotus-mode-option`, `.toggle-slider`, `body[data-play-view="daily"]` transitions, centered tracked labels
- **Current Behaviour:** 15 sub-12px font sizes (`0.54rem` / `8.6px`..`0.82rem`) and 16 `letter-spacing` values (`0.025em–0.38em`) fragment hierarchy; `"DAILY CHALLENGE"` wraps onto 2 lines at `821–960px` width & `844×390` (`0.62rem`, `9.9px`); centered tracked headers (`.subtitle`, `.footer-band`, `.leaderboard-trigger`) shift left by half their trailing `letter-spacing`; `.lotus-mode-option` color transitions `150ms` vs slider `200ms`, while `body` / `.hero h1` / `.panel-card` flash Casual ↔ Daily themes in `0ms`.
- **Observed Problem:** Toggling Casual ↔ Daily feels visual-snappy in a jarring way while the segmented pill glides cleanly; wrapped two-line toggle button looks uneven beside single-line `"Casual"`.
- **Evidence:** `styles.css:152-186, 317-320, 389, 1020, 2022, 3957-4027`; Live Mobile `844×390` (`"Daily Challenge"` 2-line wrap).
- **Proposed Improvement:** Consolidate micro-text onto 3 semantic scale tokens (`--fs-xs: 0.7rem`, `--fs-sm: 0.78rem`, `--fs-label: 0.85rem` floor >= `11px` for interactive labels) and 3 tracking tokens (`0.08em`, `0.14em`, `0.24em`); give `.lotus-mode-control` slightly cleaner responsive width (`clamp` padding & compact `0.08em` tracking + `0.68rem`) so `"Daily Challenge"` stays single-line cleanly; match `text-indent: var(--tracking)` (or `padding-inline-start` balance) on centered tracked lines; sync `.lotus-mode-option` `color` + Daily card/background color transitions cleanly to `200ms cubic-bezier(0.4, 0, 0.2, 1)` (off under reduced motion).
- **Why It Improves Experience:** Unifies typography rhythm and turns switching between Casual parchment and Daily nocturnal slate into one cohesive, tranquil breath.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Define 3 `--fs-*` / `--ls-*` tokens in `:root`, apply cleanly to UI controls, adjust `.lotus-mode-option` padding/tracking, and transition `background-color`, `color`, and `border-color` `200ms` across mode switch.
- **Expected Outcome:** Zero 2-line `"Daily Challenge"` wraps; smooth `200ms` color morph when switching Casual ↔ Daily; optical centering of `.footer-band` & `.subtitle`.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-017` & `POL-019`
- **Acceptance Criteria:** `"Daily Challenge"` fits on 1 line at `844×390`, `821×900`, `1366×768`; slider text color tracks pill glide synchronously.
- **Verification Method:** Browser view across `821px–1366px` & `844×390` + interactive mode toggle check.

### `POL-059` — Fix invalid `<dl>` markup, inverted `<h2>`/`<h1>` hierarchy, misused `<nav>`, missing `<header>` landmark, `auth-callback` `<main aria-live>`, & nickname `<label>` + `novalidate`
- **Status:** `DONE` *(Round 4)*
- **Category:** Accessibility / HTML Semantics | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 4`
- **Relevant Passing Audits:** PASS 13
- **Scores (`I/F/C/Conf / E/R`):** `3 / 3 / 4 / 5` ÷ `2 / 1` = `3.60 / 1.60` → **Priority Score: `2.25`**
- **Screen / Component:** `index.html`, `auth-callback.html`, `src/ui.js`
- **Current Behaviour:** `.stats-list` `<dl>` contains `<div class="stats-divider"><span>Personal History</span></div>` (invalid `<dl>` child model); `<h2>` headings in left `<aside>` precede `<h1>Darkenn</h1>`; `<nav class="quick-actions">` wraps non-navigation action buttons; `.corner-tools` sits at end of `<body>` outside landmarks (wrong reading/Tab order); `auth-callback.html` sets `aria-live="polite"` on `<main>`; `#daily-profile-form` uses mixed native pattern validation without `novalidate`, lacks visible `<label>`, uses invalid `inputmode="latin"`, and omits `aria-invalid`; `#google-signin-button` sets `aria-label` on roleless `<div>`.
- **Observed Problem:** Screen reader landmark list, heading outline (`h2` -> `h1`), Tab order (`.corner-tools` last in DOM, top-right visually), and form error announcements fail clean WCAG 1.3.1 / 2.4.3 / 3.3.1 structure.
- **Evidence:** `index.html:54, 83, 111, 144, 180, 193-210, 267, 320-348, 545-583`; `auth-callback.html:10`.
- **Proposed Improvement:** Move `.corner-tools` into `<header class="page-header">` at top of `<body>`; split `#stats-list` into two valid `<dl>`s around an `<h3>Personal History</h3>`; change `<nav class="quick-actions">` -> `<div role="group">`; move `<h1>Darkenn</h1>` or visually keep it above `<aside>` in DOM (ordered cleanly with CSS Grid `grid-area` so `<h1>` comes before `<h2>`s in DOM too!); move `aria-live="polite"` solely to `#auth-callback-status`; add `novalidate`, `<label for="leaderboard-name-input">`, `inputmode="text"`, and `aria-invalid` on profile error; remove `aria-label` from `.google-signin-button` `<div>`.
- **Why It Improves Experience:** Clean semantic document outline, natural keyboard Tab order (header menu/sound -> hero/selectors -> setup -> board -> controls/stats -> footer), and reliable AT form errors.
- **Relevant Source Files:** `index.html`, `auth-callback.html`, `styles.css`, `src/ui.js`
- **Exact Implementation Approach:** Reorder `<header>` (`corner-tools` + optionally `<div class="hero">` so `<h1>` comes first in DOM!), keep visual desktop/mobile grid areas via explicit `grid-column`/`grid-row`, split `<dl>`, and update form attributes + `ui.js:279` (`aria-invalid`).
- **Expected Outcome:** Valid HTML landmark/heading tree (`header` -> `main` (`h1` -> `h2` -> `h3`) -> `footer`); logical top-to-bottom Tab sequence.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Ensure CSS Grid placement matches `POL-006` & `POL-032`
- **Acceptance Criteria:** Heading-order & HTML validator audit shows zero `<dl>` nesting errors, `<h1>` before every `<h2>`, and top-right `.corner-tools` tabbed right after skip/start.
- **Verification Method:** Automated DOM structure check + full Tab-order walk in browser.

### `POL-060` — Microcopy & terminology consistency pass (`neighbours`, Daily reveal copy, `"Practice Board"`, Forfeit scope, `"Stage Best"`, `"hint used"` spacing, meta tag)
- **Status:** `DONE` *(Round 10 — Choice B: keeping `Moves` in Casual, `Taps` in Daily/Leaderboard; keeping `Ranked time` casing for UI contract parity)*
- **Category:** Microcopy & Communication | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 10`
- **Relevant Passing Audits:** PASS 09, PASS 14, PASS 17
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.85`**
- **Screen / Component:** Copy across `index.html`, `leaderboard.html`, `src/onboarding.js`, `src/ui.js`
- **Exact Before → After Microcopy Consolidation:**
  1. Dialect consistency (`src/onboarding.js:19, 27` & intro): `"neighbors"` → `"neighbours"` (matches `index.html:7, 510`); `"Skip tutorial"` / `"Replay Tutorial"` → `"Skip"` / `"Replay Tutorial"` / `"First Light Tutorial"`.
  2. Meta description (`index.html:23`): `"A calm Lights Out-style logic puzzle built with AI coding tools."` → `"Turn every light off across Full Light and Half Light puzzles, or compete in the Daily Challenge."`
  3. Stats labels (`index.html:322, 334`, `src/ui.js:512, 663, 705-708`): `"Personal History"` → `"Stage Best"` (or `"Stage History"`); fix `"hint used00:12"` spacing (`"Hint used · "` visually & `"Hint used, "` SR spacing); fix folded layer label accuracy (`"back light ..., front light ..."` reflecting `foldSides` side rather than static `"bottom/top"`). (**Choice B Locked:** keep `"Moves"` across Casual campaigns `Full Light` & `Half Light`, reserving `"Taps"` for Ranked Daily & Global Leaderboard.)
  4. Daily lobby (`index.html:177, 213-214`, `src/ui.js:188, 240, 285`): Keep `index.html` fallback & `ui.js` in sync: `"One ranked attempt per grid each UTC day. Clock starts on reveal; Reset & Hints are disabled."`; unify `"Start Challenge"` (or `"Begin Challenge"`) across HTML/JS; unplayed closed historical date: `"You can replay the board in practice."` / `"Replay Board"` → `"You can still play this board in practice."` / `"Practice Board"`.
  5. Nickname help & Forfeit dialog (`index.html:207, 428`, `src/ui.js:804-806`): `"4-15 letters or numbers. No symbols or space."` → `"4–15 letters or numbers. No spaces or symbols."`; Forfeit dialog: `"Forfeiting ends today’s leaderboard-eligible run."` → `"Forfeiting ends today’s ranked ${grid} ${style} run. Other grid sizes stay open."` (standardize curly apostrophe `today’s`, drop unreachable `"Forfeiting ends this practice run."` branch).
  6. Leaderboard (`leaderboard.html:47, 79`, `src/ui.js:897, 911`, `src/leaderboardPage.js`): Subtitle `"Daily Challenge"` → `"All-Time Daily Rankings · Across all grids & days"`; column `"Ranked time"` → `"Ranked Time"` (Title Case matching `"Score"`, `"Best Time"`); clarify Hall of Calm error (`"Rankings unavailable right now."` + retry instead of `"Rankings are resting."` for actual errors; keep `"Demo · Grid"` clearly labeled on local preview or `"Sample · Grid"`).
- **Why It Improves Experience:** Gives every sentence across Darkenn consistent tone, precision, UK spelling parity, and honesty without wordiness.
- **Relevant Source Files:** `index.html`, `leaderboard.html`, `src/onboarding.js`, `src/ui.js`, `src/leaderboardPage.js`
- **Exact Implementation Approach:** Update strings cleanly across those 5 files (verify `tests/*.test.mjs` string assertions!).
- **Expected Outcome:** Zero spelling mismatches, zero placeholder AI meta text, crisp title-casing, unambiguous modal/lobby explanations.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Coordinate Daily copy with `POL-024`, `POL-025`, `POL-038`
- **Acceptance Criteria:** Automated grep checks confirm consistent spelling & exact UI label alignment; `node --test` passes.
- **Verification Method:** Test suite + visual text review across every screen state.

### `POL-061` — Polish Share fallback, Daily Practice share stats, locked share-link toast, toast `aria-hidden` bug, & repeat-toast re-pulse/SR trigger
- **Status:** `DONE` *(Round 9)*
- **Category:** Sharing / Notifications | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 9`
- **Relevant Passing Audits:** PASS 06, PASS 09, PASS 12, PASS 13, PASS 14
- **Scores (`I/F/C/Conf / E/R`):** `3 / 2 / 4 / 5` ÷ `2 / 1` = `3.35 / 1.60` → **Priority Score: `2.09`**
- **Screen / Component:** `shareCurrentPuzzle()`, `applyUrlParams()`, `showToast()`, `#toast` (`index.html:484`, `src/main.js:912-956, 1002-1008`, `src/share.js:21-43`, `src/ui.js:836-846`)
- **Current Behaviour:** `shareCurrentPuzzle()` silently swallows clipboard failures; Daily Practice wins omit moves/time from share text; opening a locked `?stage=...` URL quietly dumps player onto `3×3` Stage 1 with no explanation; `#toast` hardcodes `aria-hidden="true"` forever; repeating identical `showToast(msg)` skips SR re-announcement and visual pulse.
- **Observed Problem:** Failed shares look unresponsive; friends sharing Stage 30 links leave recipients bewildered on Stage 1.
- **Evidence:** `src/main.js:912-956, 1002-1008`; `src/share.js:21-43`; `src/ui.js:836-846`; `index.html:484`.
- **Proposed Improvement:** Toast `"Could not copy — copy the page link from your address bar."` on clipboard error; include practice moves/time (`(Practice)`) cleanly in `buildRankedDailySharePayload` when solved without official result; toast `"That stage unlocks after earlier clears — opened your next stage."` when requested `?stage=` is locked; keep `#toast` hidden visually (`opacity` + `aria-hidden="true"` solely for visual duplication since `#toast-announcement` holds `role="status"`!), and pulse/clear-and-reset `#toast-announcement` on `rAF` for repeat toasts.
- **Why It Improves Experience:** Closes awkward silent failures on Share, shared URLs, and rapid repeated button toasts.
- **Relevant Source Files:** `src/main.js`, `src/share.js`, `src/ui.js`, `styles.css`
- **Exact Implementation Approach:** Update clipboard `catch` in `main.js:953`; pass `moves`/`time` into `buildRankedDailySharePayload` for solved practice; check `if (stageId && requested !== -1 && !canSelectCampaignStage(...)) showToast(...)`; add `is-pulsing` WAAPI/CSS bump & `rAF` SR reset in `showToast()`.
- **Expected Outcome:** Responsive feedback on clipboard errors, practice shares, locked links, and repeat blocked taps.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Check `tests/share.test.mjs` expectations
- **Acceptance Criteria:** `tests/share.test.mjs` passes; blocked clipboard triggers toast; locked `?stage=full-4-s10` shows toast on fresh browser.
- **Verification Method:** `node --test tests/share.test.mjs` + browser check on locked stage link.

### `POL-062` — Add cross-tab `localStorage` sync (`storage` event), offline mid-run toast & focus guard, & keep Daily grid/date across Casual toggles
- **Status:** `DONE` *(Round 13)*
- **Category:** Edge Cases / State Sync | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 09, PASS 12
- **Scores (`I/F/C/Conf / E/R`):** `3 / 2 / 4 / 5` ÷ `2 / 1` = `3.35 / 1.60` → **Priority Score: `2.09`**
- **Screen / Component:** Cross-tab & offline resilience (`src/main.js`, `src/rankedDailyGame.js`)
- **Current Behaviour:** Playing or muting in Tab B leaves Tab A's sound icon & campaign stage locks stale until reload; going `offline` during a live Daily run disables board cells with no toast or focus shift to `#daily-resume-connection`; toggling Casual <-> Daily calls `rankedDaily.close()`, forgetting selected Daily grid size or historical date.
- **Observed Problem:** Multi-tab players lose sync cleanly, and offline disconnects silently freeze the board mid-click.
- **Evidence:** `src/main.js:1075-1105, 1182-1187, 1193`; `src/rankedDailyGame.js`.
- **Proposed Improvement:** Listen on `window` `storage` event for `darkenn:sound:v1` and `darkenn:campaign:*:v1` (re-sync sound icon & reload merged campaign bests safely without clobbering active board moves); on `offline` during active Daily, `showToast("Connection lost — reconnect to continue today’s run.", 4000)` and focus `#daily-resume-connection` if focus was on a now-disabled tile; cache last selected Daily `{ gridSizeByRuleset, date }` in session state cleanly across Casual switches.
- **Why It Improves Experience:** Seamless resilience when switching tabs, bouncing connections, or comparing Casual vs Daily rules.
- **Relevant Source Files:** `src/main.js`, `src/state.js`
- **Exact Implementation Approach:** Add `window.addEventListener("storage", ...)` safely inside `main.js`; enhance `offline` listener (`main.js:1182`); save `lastDailySelection` in `state` before `rankedDaily.close()` and pass into `rankedDaily.enter(...)` when returning to Daily.
- **Expected Outcome:** Toggling Mute in Tab A updates Tab B's icon automatically; going offline explains cleanly; switching Daily `7×7` -> Casual -> Daily returns to `7×7`.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Multi-tab mute check syncs immediately; switching Casual -> Daily restores chosen grid size.
- **Verification Method:** Two-tab local browser test + DevTools Network `Offline` simulation during Daily Practice / mock run.

### `POL-063` — Replay Hint pulse on consecutive `Hint` clicks after `3.9s`, & unify scroll-reveal across Full Light & Half Light hints
- **Status:** `DONE` *(Round 7)*
- **Category:** Interaction / Hint Feel | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 06, PASS 07
- **Scores (`I/F/C/Conf / E/R`):** `2 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.25`**
- **Screen / Component:** Casual `Hint` interaction (`src/main.js`, `src/ui.js`, `styles.css:1738`)
- **Current Behaviour:** `board-hint-pulse` runs 3 times (`3.9s`) and stops; pressing `Hint` again without moving leaves `.is-hinted` intact so the violet pulse never replays; `revealFoldHint` only scrolls Fold hints, not Casual Full Light hints.
- **Observed Problem:** Players coming back from thinking for 10 seconds click `Hint` again and wonder if the button registered.
- **Evidence:** `src/main.js:736, 841-862`; `src/ui.js:494-505`; `styles.css:1738-1743`.
- **Proposed Improvement:** Rename `revealFoldHint` -> `revealHint` for both Full & Half Light; toggle a transient pulse-reset class (via `rAF` or WAAPI re-trigger) whenever `Hint` is pressed on an already-hinted cell/button.
- **Why It Improves Experience:** Makes `Hint` feel alive on every single press.
- **Relevant Source Files:** `src/main.js`, `src/ui.js`, `styles.css`
- **Exact Implementation Approach:** Add `retriggerHintPulse(el)` removing & re-applying `.is-hinted` (`void el.offsetWidth`) when not reduced-motion; call `revealHint` cleanly from Casual `showHint()` too.
- **Expected Outcome:** Re-clicking `Hint` smoothly replays the 3-pulse violet cue and scrolls off-screen boards back into view.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-012`
- **Acceptance Criteria:** Clicking `Hint` twice (`5s` apart) replays pulse cleanly.
- **Verification Method:** Browser test on `3×3` Full Light and `4×4` Half Light.

### `POL-064` — Move animated `box-shadow` & `filter: brightness()` keyframes onto GPU-composited `::after` `opacity` layers
- **Status:** `DONE` *(Round 8)*
- **Category:** Performance / Animation | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 07, PASS 11
- **Scores (`I/F/C/Conf / E/R`):** `2 / 4 / 4 / 5` ÷ `2 / 1` = `3.50 / 1.60` → **Priority Score: `2.19`**
- **Screen / Component:** `board-hint-pulse` (`styles.css:1738`), `onboarding-light-glow` (`styles.css:3489`), `onboarding-teach-neighbor` (`styles.css:3534`)
- **Current Behaviour:** CSS `@keyframes` directly animate `box-shadow`, `outline-color`, and `filter: brightness()`, forcing main-thread paint/shadow re-rasterization on infinite onboarding loops and hints.
- **Observed Problem:** Causes avoidable CPU/paint wakeups on idle tutorial screens and battery drain on phones.
- **Evidence:** `styles.css:1738-1743, 3489-3504, 3534-3537`.
- **Proposed Improvement:** Move peak halo shadow onto a static `::after` overlay and animate `opacity` (+ `transform` where scaled) so animations stay 100% on the compositor thread.
- **Why It Improves Experience:** Smoother subtle breathing animations with zero per-frame blur repaint.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Convert `onboarding-light-glow` & `onboarding-teach-neighbor` keyframe paint properties to `opacity`/`transform` cleanly over static pseudo-layer shadows.
- **Expected Outcome:** Identical subtle glow breath running compositor-only.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** DevTools Rendering -> Paint flashing shows zero continuous repaints during idle First Light intro.
- **Verification Method:** DevTools Performance/Paint Flashing check on First Light.

### `POL-065` — Retain Liquid Light `<canvas>` DOM mount (toggle `hidden` instead of `remove()/append()`), drop redundant resize listener, & pool typed arrays
- **Status:** `DONE` *(Round 8)*
- **Category:** Performance / Rendering | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 11
- **Scores (`I/F/C/Conf / E/R`):** `2 / 5 / 4 / 4` ÷ `2 / 1` = `3.55 / 1.60` → **Priority Score: `2.22`**
- **Screen / Component:** `src/liquidLight.js:33, 66-69, 96, 206-208`, `src/liquidField.js:74-135`
- **Current Behaviour:** `settle()` calls `canvas.remove()` after every 450ms tap and `prepare()` calls `board.append(canvas)` on the next tap, churning GPU backing layers; both `ResizeObserver` and `window.resize` fire `measure()` (which reads layout immediately after `renderBoard`); `startField` allocates fresh `Float32Array`s per bulb per tap.
- **Observed Problem:** Extra layer creation & GC pressure during long 50-puzzle play sessions on mobile.
- **Evidence:** `src/liquidLight.js:33, 68, 96, 206-208`; `src/liquidField.js:74-135`.
- **Proposed Improvement:** Keep `<canvas>` mounted inside `#board` (`hidden = true` when idle rather than `remove()/append()`); attach `window.resize` fallback only when `typeof ResizeObserver !== "function"`; reuse/pool scratch typed arrays in `liquidField`. Also verify `#board` CSS layout (`~cell` selectors or `.fold-flap`) ignores `<canvas class="liquid-light-canvas">`.
- **Why It Improves Experience:** Cuts compositor layer churn and heap allocations cleanly across hundreds of taps.
- **Relevant Source Files:** `src/liquidLight.js`, `src/liquidField.js`, `styles.css`
- **Exact Implementation Approach:** Keep canvas node with `canvas.hidden = true` in `settle()` (`pointer-events: none; position: absolute`), ensure `measure()` caches rect when unchanged, and omit duplicate resize listener when `ResizeObserver` exists.
- **Expected Outcome:** Zero DOM attach/detach per tap; lower mobile GC churn; identical visual rendering.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Confirm `board.children` selectors in `foldAnimation.js:21` filter `.board-cell` (already true: `cell.classList.contains("board-cell")`)
- **Acceptance Criteria:** `tests/liquidLight.test.mjs` and `tests/liquidField.test.mjs` pass cleanly.
- **Verification Method:** `node --test tests/liquid*.test.mjs` + Chrome Layers / Performance recording across rapid taps.

### `POL-066` — Expand mobile `playFastInk` corner coverage (`62%` core stop / `620ms`) and add clean fade-in transition on `resetInkTransition()`
- **Status:** `DONE` *(Round 8)*
- **Category:** Motion / Mobile Visual Polish | **Type:** `[Objective Defect]` | **Tier:** `P2` | **Target Round:** `Round 8`
- **Relevant Passing Audits:** PASS 02, PASS 07, PASS 10
- **Scores (`I/F/C/Conf / E/R`):** `3 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.60`**
- **Screen / Component:** `.ink-overlay-fast` & `body.is-solving-transition` (`styles.css:2075-2119`, `src/inkTransition.js:20-21, 136`)
- **Current Behaviour:** At `576ms` modal open (`FAST_MODAL_MS`), the `58%` solid core reaches `~50.5vmax`, leaving bright parchment slivers at tall `9:20` phone corners (`~54.8vmax` diagonal); removing `body.is-solving-transition` snaps dimmed `.decor` back in 1 frame.
- **Observed Problem:** Bright outer corner seams flash briefly behind the dark mobile Win Modal, and restarting snaps ambient bamboo/stones back sharply.
- **Evidence:** `styles.css:2075-2119`; `src/inkTransition.js:20-21, 136`.
- **Proposed Improvement:** Broaden solid gradient core stop `58% -> 64%` (`opacity` transition untouched) and add matching `transition: opacity 200ms ease` onto base `.decor` / `.decor-lotus` (skipped under reduced motion) so ambient art fades cleanly back in on restart.
- **Why It Improves Experience:** Seamless edge-to-edge ink cover on tall phones (`20:9`) and gentle calm restoration when starting the next round.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Adjust stops in `.ink-overlay-fast::before` (`L2089`: `64%`, `76%`, `88%`) and put `transition: opacity 200ms ease` cleanly on `.decor, .decor-lotus`.
- **Expected Outcome:** Tall `390×844` / `412×915` phones show full dark ink corners when `#win-modal` reveals; ambient decor fades gently back on `Next Stage`.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `tests/liquidWin.test.mjs` passes; visual check at `390×844` shows zero un-covered corner parchment on Win Modal open.
- **Verification Method:** Browser solve at `390×844` & `412×915`.

### `POL-067` — Align `#fold-tooltip` neatly below `.fold-actions` (or tighter offset) so it never covers `.board-frame`'s bottom bezel
- **Status:** `DONE` *(Round 6)*
- **Category:** Pixel-Level Refinement / Board Clarity | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 6`
- **Relevant Passing Audits:** PASS 02, PASS 05, PASS 06
- **Scores (`I/F/C/Conf / E/R`):** `2 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.25`**
- **Screen / Component:** Half Light `#fold-tooltip` (`styles.css:1592-1634`)
- **Current Behaviour:** Live Desktop & Mobile audits observed hovering a dot fold button spawns `#fold-tooltip` above the button directly overlapping the lower dark bezel of `.board-frame`.
- **Observed Problem:** Tooltip overlaps the main game frame instead of reading cleanly in the dot-control zone.
- **Evidence:** Live Desktop QA (`step_38` / Half Light observation) & `styles.css:1592-1634`.
- **Proposed Improvement:** Position `#fold-tooltip` cleanly **below** `.fold-actions` (`top: calc(100% + 8px)` instead of upward over the board bezel — or centered right between board bezel & button when vertical gap allows, e.g., below the dot row keeps the board 100% unobstructed and clears `footer-band` now that `POL-006` unfixes `.footer-band`!).
- **Why It Improves Experience:** Keeps the board completely clean when reading tooltips or checking disabled reasons.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Flip `.fold-tooltip` vertical placement to `top: calc(100% + 8px)` (flipping pointer triangle upward cleanly) and keep horizontal clamp within viewport (`left` clamped cleanly).
- **Expected Outcome:** Hovering/focusing any fold button displays the crisp charcoal pill cleanly underneath the button row, zero bezel overlap.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Works best alongside `POL-006` (unpinned flow footer)
- **Acceptance Criteria:** Tooltip `rect.top > boardFrame.bottom` across all viewports with zero horizontal viewport clip at `320px`.
- **Verification Method:** Browser hover check at `320×568` and `1366×768`.

### `POL-068` — Clarify active vs browsing grid state and preserve `.option-button.is-active` hover contrast
- **Status:** `DONE` *(Round 6)*
- **Category:** Interaction Feedback / Visual Distinction | **Type:** `[UX Judgement]` | **Tier:** `P2` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 05, PASS 06
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.85`**
- **Screen / Component:** Stage & Size pickers (`#fold-size-options`, `#fold-puzzle-options`, `#daily-size-picker`)
- **Current Behaviour:** Clicking a different size in Casual (`e.g. 5×5` while on `4×4` Stage 2) leaves `#fold-puzzle-options` showing `1..12` with zero pressed stage (confusing first-time players waiting for the board to change); hovering an active `.option-button.is-active` replaces its gradient with white cream (`L1026`), washing it out.
- **Observed Problem:** Players click `5×5` expecting the board to change grid size immediately, and see zero indication that they still need to pick Stage `1` (or how to return to the active stage!).
- **Evidence:** Live Desktop QA (`clicking 5×5 or 7×7 updates only stage-number grid and keeps old board active`); `styles.css:1026-1048, 1099-1195`; `src/ui.js:350-384`.
- **Proposed Improvement:** Keep active `.option-button.is-active` crisp on hover (subtle brightness/border lift without washing out to cream); in Casual `size` button handler (`ui.js:374-384`), differentiate `is-playing` (the live board's size!) vs `is-browsing` (the inspected picker page's size) OR when the newly clicked size is unlocked, show a clear 1-line helper cue inside `#fold-setup` (`"Pick a stage in 5×5"` or auto-select the active/next unfinished stage cleanly? Wait: wait — auto-switching stage directly on size click changes gameplay navigation if unintentional, whereas subtle `"Browsing 5×5 · Pick a stage below (Playing 4×4)"` caption + `is-playing` border dot gives total clarity zero surprise!).
- **Why It Improves Experience:** Ends the exact "why didn't the board change when I clicked `5×5`?" moment observed during Live Desktop QA.
- **Relevant Source Files:** `src/ui.js`, `styles.css`
- **Exact Implementation Approach:** Add `is-playing` class on the size button matching `game.size`; update `#campaign-progress` / caption when `foldPicker.size !== puzzle.size` to read `"Playing ${formatGridSize(puzzle.size)} · Pick a ${formatGridSize(foldPicker.size)} stage"` (if unlocked), and preserve `.is-active` dark sage fill under `:hover`.
- **Expected Outcome:** Crystal-clear distinction between browsing grid chapters and playing the current stage.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-049`
- **Acceptance Criteria:** Clicking unlocked `5×5` shows `"Playing 4×4 · Pick a 5×5 stage"` and retains active sage styling on `4×4`; hovering active buttons never washes text out.
- **Verification Method:** Browser click test across size tabs in Casual Full Light & Half Light.

---

## P3 — Subtle Refinements, Asset Optimization & Pruning (`PASS 16: Subtraction`)

### `POL-069` — Tight-crop 70–82% empty canvas & clean faint baked checkerboard squares on scenic WebP assets, downscaling to 2× display size
- **Status:** `DONE` *(Round 13)*
- **Category:** Performance / Asset Craft | **Type:** `[Objective Defect]` | **Tier:** `P3` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 02, PASS 11, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `2 / 5 / 4 / 5` ÷ `2 / 1` = `3.55 / 1.60` → **Priority Score: `2.34`**
- **Screen / Component:** Background decorative WebP art (`assets/theme-zen/art/`)
- **Current Behaviour:** `2shore-stones-bottom-left.webp`, `mountain-mist-left/right.webp`, `mist-bottom-left.webp` carry 70–82% empty transparent pixels; `brand-top-ring.webp` (`295.9 KB`, `1254×1254`), `bamboo-small-left.webp` (`118.2 KB`, `1006×1564`), and `bamboo-top-left.webp` (`365.5 KB`, `1086×1448`) far exceed 2× CSS display boxes; `stats-stones-corner.webp` and bamboo leaf highlights contain faint baked transparency checkerboard squares.
- **Observed Problem:** Inflates cold payload by `~900 KB–1.1 MB` (~`10+ MB` decoded bitmap RAM) and introduces faint square grid noise in translucent highlights.
- **Evidence:** Pixel bounding-box & byte audit of all 11 WebP files in `assets/theme-zen/art/`.
- **Proposed Improvement:** Losslessly crop bounding boxes, clean faint checkerboard alpha pixels on stone/bamboo highlights, downscale cleanly to 2× max desktop CSS size, and proportionally preserve rendered coordinates in `styles.css`.
- **Why It Improves Experience:** Faster first load & cleaner transparent ink highlights with zero perceptible desktop quality loss.
- **Relevant Source Files:** `assets/theme-zen/art/*.webp`, `styles.css`
- **Exact Implementation Approach:** Crop & resize cleanly while documenting target dimensions and re-verifying visual alignment in `styles.css` (`decor-*`, `hero-ornament`, `stats-stones`).
- **Expected Outcome:** `~900 KB+` smaller cold load and spotless alpha highlights.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Visual screenshot diff required against baseline
- **Acceptance Criteria:** Re-encoded assets total `< 550 KB` across scenic WebPs; desktop screenshot diff shows matched composition & zero seam shifts.
- **Verification Method:** File byte check + `1440×900` & `2560×1440` before/after screenshot visual diff.

### `POL-070` — Replace `.decor-mist-left/right` `blur(0.3px)` filter and isolate `.decor` paint containment
- **Status:** `DONE` *(Round 13)*
- **Category:** Performance / Compositing | **Type:** `[UX Judgement]` | **Tier:** `P3` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 11, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `2 / 5 / 3 / 5` ÷ `1 / 1` → **Priority Score: `3.55`**
- **Screen / Component:** `.decor`, `.decor-mist-left`, `.decor-mist-right` (`styles.css:137-149, 218-245`)
- **Current Behaviour:** `.decor-mist-*` applies an imperceptible `filter: blur(0.3px) saturate(0.88) contrast(1.06)` across large scenic layers; `.decor` lacks `contain: strict`.
- **Observed Problem:** Unnecessary sub-pixel filter compositing on large background layers.
- **Evidence:** `styles.css:223`.
- **Proposed Improvement:** Remove `blur(0.3px)` from `.decor-mist-*` and set `contain: layout style paint` on `.decor`.
- **Why It Improves Experience:** Trims GPU shader filter work silently with identical visual softness.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Remove `blur(0.3px)` at `styles.css:223` and add `contain: strict` to `.decor`.
- **Expected Outcome:** Zero visual delta, leaner fixed-layer paint.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Screenshot diff indistinguishable; zero filter blur pass on `.decor-mist-*`.
- **Verification Method:** Browser DevTools layer inspection + screenshot compare.

### `POL-071` — Delete orphaned `stats-heading-icon.png` (`158.4 KB`), unused `src/confetti.js`, & unused `src/storage.js`
- **Status:** `DONE` *(Round 13)*
- **Category:** Subtraction / Repo Hygiene | **Type:** `[Objective Defect]` | **Tier:** `P3` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 11, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `1 / 1 / 4 / 5` ÷ `1 / 1` → **Priority Score: `2.40`**
- **Screen / Component:** Repo cleanup (`assets/theme-zen/art/stats-heading-icon.png`, `src/confetti.js`, `src/storage.js`)
- **Current Behaviour:** `stats-heading-icon.png` (`158,433 B`), `src/confetti.js` (`4,870 B`), and `src/storage.js` (`3,899 B`) are never imported or displayed anywhere (`stats-heading-icon.png` is still listed in `.assetsignore`). *(Note: keep `src/supabase.js` and `src/scoreSubmission.js` quarantined per `AGENTS.md` / `tests/releaseHardening.test.mjs:174`!).*
- **Observed Problem:** Dead asset shipped in Cloudflare bundle (`.assetsignore` allows `stats-heading-icon.png`) and dead code confuses future contributors (`KI-10`).
- **Evidence:** Repo-wide `rg` search; `.assetsignore`; `docs/Known_Issues_And_Followups.md:110` (`KI-10`); `src/confetti.js`; `src/storage.js`.
- **Proposed Improvement:** Remove `stats-heading-icon.png`, `src/confetti.js`, `src/storage.js`, prune `stats-heading-icon.png` from `.assetsignore`, and resolve `KI-10` in `docs/Known_Issues_And_Followups.md` & `AGENTS.md` module map. *(Verify first no test imports `confetti.js` or `storage.js`!)*
- **Why It Improves Experience:** Shrinks deployable surface and eliminates stale code traps cleanly.
- **Relevant Source Files:** `assets/theme-zen/art/stats-heading-icon.png`, `src/confetti.js`, `src/storage.js`, `.assetsignore`, `AGENTS.md`, `docs/Known_Issues_And_Followups.md`
- **Exact Implementation Approach:** `rg` confirm zero active references -> delete files -> update `.assetsignore` & docs -> verify `tests/releaseAssets.test.mjs` & `tests/releaseHardening.test.mjs`.
- **Expected Outcome:** Cleaner codebase and 158 KB trimmed from static asset output.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Check `tests/*.test.mjs` for any `confetti.js` / `storage.js` test references first
- **Acceptance Criteria:** All `node --test` tests (including `releaseAssets.test.mjs` and `releaseHardening.test.mjs`) pass.
- **Verification Method:** Full `node --test` run.

### `POL-072` — Prune ~120+ lines of unreferenced legacy CSS selectors from `styles.css`
- **Status:** `DONE` *(Round 13)*
- **Category:** Subtraction / CSS Payload | **Type:** `[Objective Defect]` | **Tier:** `P3` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 11, PASS 15, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `1 / 5 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.40`**
- **Screen / Component:** `styles.css`
- **Current Behaviour:** ~18 orphaned rules remain: `.hero-rule`, `.section-icon`, `.grid-icon`, `.bar-icon::before`, `.lb-microcopy*`, `.leaderboard-return-daily*`, `.date-cell`, `.difficulty-cell`, `#grid-size-options`, `.option-grid--difficulty*`, `.board-meta` pill decorations on permanently `.visually-hidden` node, `#classic-setup`, `.board-caption`, `.play-icon`, `.sun-icon`, `.decor-sprig`, `.daily-submit-message`, `.daily-submit-retry`, and obsolete `[data-status]` variants.
- **Observed Problem:** Adds dead CSS weight and misleads developers auditing active selectors.
- **Evidence:** Confirmed zero matches across `index.html`, `leaderboard.html`, `auth-callback.html`, `src/*.js`, `prototypes/`.
- **Proposed Improvement:** Remove verified unreferenced rules and redundant empty `content: none` overrides cleanly.
- **Why It Improves Experience:** Leaner, more maintainable single stylesheet.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Remove dead blocks and verify `rg` zero hits across all HTML/JS/tests before committing.
- **Expected Outcome:** Cleaner `styles.css` (~200+ lines lighter) with identical visuals.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Zero missing styles across screenshots; smaller `styles.css`.
- **Verification Method:** Grep verification + full desktop/mobile screenshot check.

### `POL-073` — Prune unused live JS exports/fields (`beginGoogleSignIn`, unused modal `state` fields, legacy `config.js` constants, `.is-static`)
- **Status:** `DONE` *(Round 13)*
- **Category:** Code Hygiene / Subtraction | **Type:** `[UX Judgement]` | **Tier:** `P3` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 11, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `1 / 2 / 4 / 5` ÷ `1 / 1` → **Priority Score: `2.65`**
- **Screen / Component:** `src/main.js:351`, `src/state.js:40-44`, `src/config.js:4-13`, `src/onboarding.js:436`
- **Current Behaviour:** Dead symbols sit inside active shipped bundles (`beginGoogleSignIn`, `leaderboardOpen/Status/Rows/Error/Filters`, `GRID_SIZE_OPTIONS`/`DIFFICULTY_CONFIG`/`GAME_MODES`/`GENERATOR_VERSION`, `.is-static`). *(Keep legacy `foldGame.js` exports intact if tested by `tests/foldTheNight.test.mjs`, OR verify tests first!)*
- **Observed Problem:** Dead state/exports add clutter and mental overhead.
- **Evidence:** Direct usage trace across `src/` and `tests/`.
- **Proposed Improvement:** Remove unreferenced symbols cleanly after checking tests don't import `config.js` legacy exports.
- **Why It Improves Experience:** Tighter, clearer modules.
- **Relevant Source Files:** `src/main.js`, `src/state.js`, `src/config.js`, `src/onboarding.js`
- **Exact Implementation Approach:** Grep each identifier across `src/` & `tests/`, delete unused ones cleanly, run `node --test`.
- **Expected Outcome:** Smaller bundles, zero dead state flags.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Verify `tests/*.test.mjs`
- **Acceptance Criteria:** All unit tests green; app runs cleanly.
- **Verification Method:** `node --test` + smoke playthrough.

### `POL-074` — Add `<link rel="modulepreload">` for critical JS graph & align `./assets/` paths
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Load Latency | **Type:** `[UX Judgement]` | **Tier:** `P3` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 01, PASS 11, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 3 / 5` ÷ `1 / 1` → **Priority Score: `3.90`**
- **Screen / Component:** `index.html` `<head>`
- **Current Behaviour:** `src/main.js` is discovered only at line `585` of `index.html`, then discovers imports sequentially across 4–5 network RTTs before painting the initial board.
- **Observed Problem:** Delays initial board display on slower mobile networks.
- **Evidence:** `index.html:585`; waterfall inspection of `src/main.js` imports.
- **Proposed Improvement:** Add `<link rel="modulepreload">` entries in `<head>` (with exact matching `?v=` tokens — automate validation inside `tests/releaseAssets.test.mjs` so `<head>` preload tokens never drift out of sync!) for `main.js`, `ui.js`, `state.js`, `board.js`, `casualCampaign.js`, `fullLightCampaign.js`, `campaignCatalogues.js`, `liquidLight.js`. Also standardize `/assets/` vs `./assets/`.
- **Why It Improves Experience:** Collapses multi-hop ES module round trips cleanly into parallel initial fetches.
- **Relevant Source Files:** `index.html`, `tests/releaseAssets.test.mjs`
- **Exact Implementation Approach:** Insert matching `modulepreload` tags and extend `releaseAssets.test.mjs` to enforce `?v=` token equality between `<head>` preloads and ES `import` statements!
- **Expected Outcome:** Faster time-to-interactive on throttled 3G/4G loads.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** `POL-034`
- **Acceptance Criteria:** Slow-3G DevTools trace shows parallel JS fetch instead of 4-step waterfall; `releaseAssets.test.mjs` enforces matching `?v=`.
- **Verification Method:** Chrome DevTools Network waterfall + `tests/releaseAssets.test.mjs`.

### `POL-075` — Add Cloudflare `_headers` caching rules (`no-cache` for HTML, immutable long cache for `?v=` assets & art)
- **Status:** `DONE` *(Round 12)*
- **Category:** Performance / Caching Architecture | **Type:** `[UX Judgement]` | **Tier:** `P3` | **Target Round:** `Round 12`
- **Relevant Passing Audits:** PASS 11
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 3 / 4` ÷ `1 / 1` → **Priority Score: `3.45`**
- **Screen / Component:** Cloudflare Static Assets (`wrangler.jsonc` / `_headers`)
- **Current Behaviour:** No `_headers` file exists to differentiate HTML revalidation from versioned `?v=` static assets.
- **Observed Problem:** Repeat visits either re-validate static JS/art unnecessarily or risk HTML staleness vs bumped tokens.
- **Evidence:** `git ls-files` shows absence of `_headers`; `AGENTS.md` Rule 2 describes aggressive caching pain.
- **Proposed Improvement:** Add a minimal Cloudflare Pages/Workers `_headers` policy: `Cache-Control: no-cache` on `/*.html` and `/` so bumped `?v=` tokens take effect immediately on deploy, plus `Cache-Control: public, max-age=31536000, immutable` on `/assets/*` and versioned `/src/*.js` / `/styles.css` (verify Cloudflare Workers static assets `_headers` support & `.assetsignore` whitelist!).
- **Why It Improves Experience:** Makes repeat loads nearly instantaneous while ensuring instant cache-busted deploys.
- **Relevant Source Files:** `_headers`, `.assetsignore`, `tests/releaseAssets.test.mjs`
- **Exact Implementation Approach:** Add `_headers` whitelist rule (check `wrangler.jsonc` + `tests/releaseAssets.test.mjs` `.assetsignore` matcher cleanly).
- **Expected Outcome:** Sub-50ms warm repeat loads cleanly serving latest HTML.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** `tests/releaseAssets.test.mjs` & `wrangler deploy --dry-run` (if safe/supported locally) validate cleanly.
- **Verification Method:** Unit asset test + header syntax validation.

### `POL-076` — Add keyboard `Enter`/`Space` press animation parity and smooth `.board-cell::before` `90ms` scale ease
- **Status:** `DONE` *(Round 7)*
- **Category:** Micro-Interaction / Accessibility | **Type:** `[UX Judgement]` | **Tier:** `P3` | **Target Round:** `Round 7`
- **Relevant Passing Audits:** PASS 06, PASS 07
- **Scores (`I/F/C/Conf / E/R`):** `2 / 3 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.25`**
- **Screen / Component:** `.board-cell`, buttons (`styles.css:1349-1355`, `src/ui.js`)
- **Current Behaviour:** Clicking triggers `.board-cell::before` `scale(0.97)` abruptly (0ms, no transition), and pressing `Enter` or fast `Space` on keyboard omits `:active` press squish.
- **Observed Problem:** Keyboard interaction feels slightly flatter than pointer taps; mouse `:active` snaps sharply.
- **Evidence:** `styles.css:1043-1048, 1349-1355`.
- **Proposed Improvement:** Add `transition: transform 90ms ease-out` on `.board-cell::before` (zero under reduced motion) and trigger a brief `110ms` `.is-key-pressing` state on `Enter`/`Space` keyboard activation (`detail === 0`).
- **Why It Improves Experience:** Gives keyboard players the exact tactile stone-press satisfaction mouse users get.
- **Relevant Source Files:** `styles.css`, `src/ui.js`
- **Exact Implementation Approach:** Add CSS transition + subtle `.is-key-pressing` rule alongside `:active` and toggle briefly on `#board` keydown/click (`detail === 0`).
- **Expected Outcome:** Subtle crisp press cushion on every pointer click and keyboard tap.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Pressing `Space`/`Enter` on a cell shows smooth 90ms press impulse; skipped under reduced motion.
- **Verification Method:** Keyboard gameplay check in Chromium.

### `POL-077` — Polish Half Light Stage 60 (`8×8` Chapter Finale) win modal celebration & action clarity
- **Status:** `DONE` *(Round 9)*
- **Category:** Emotional Satisfaction | **Type:** `[UX Judgement]` | **Tier:** `P3` | **Target Round:** `Round 9`
- **Relevant Passing Audits:** PASS 08, PASS 09
- **Scores (`I/F/C/Conf / E/R`):** `4 / 1 / 4 / 5` ÷ `1 / 1` → **Priority Score: `3.45`**
- **Screen / Component:** Win Modal at stage `60` of any size (`8×8` final stage especially)
- **Current Behaviour:** Solving stage 300 shows plain `"Back to Game"` button, hides modal on click, plays `playSound("start")`, and stays on the already-solved stage 60 board.
- **Observed Problem:** Clearing all 300 stages (`8×8` Stage 60!) feels identical to clearing any mid-chapter puzzle.
- **Evidence:** `src/ui.js:721-726`; `src/main.js:964-977`; `src/casualCampaign.js:76-78`.
- **Proposed Improvement:** When all 60 stages of a chapter clear (especially all 300 campaign stages!), display a quiet, dignified line in `#campaign-win-note` (`"All 300 stages complete."` when full campaign finishes, plus existing `"8×8 complete."`) and avoid calling `advanceFoldPuzzle()`/`playSound("start")` as a misleading no-op when there is no next stage (instead offer `"Replay"` or clean quiet `"Back to Board"`).
- **Why It Improves Experience:** Gives true closure and emotional payoff for completing an entire chapter or the entire campaign.
- **Relevant Source Files:** `src/ui.js`, `src/main.js`, `src/casualCampaign.js`
- **Exact Implementation Approach:** Enhance `getCampaignUnlock` cleanly when total clears reach `300`, label `#modal-new-puzzle` `"Back to Board"` when no next stage unlocks, and skip redundant advance/start sound.
- **Expected Outcome:** Worthy, calm recognition on finishing all 60 / all 300 stages without artificial fireworks.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** None
- **Acceptance Criteria:** Solving `8×8` stage 60 in unit/preview mode shows clean completion note & `"Back to Board"`.
- **Verification Method:** Browser verification on `/?mode=fold&stage=fold-8-s60` & `tests/casualCampaign.test.mjs`.

---

## P4 — `[Subjective Aesthetic]` Approved Art-Direction Polish

### `POL-078` — `[Subjective Aesthetic — APPROVED]` Align desktop side panels to one clean horizontal datum below centered Hero header
- **Status:** `DONE` *(Round 13)*
- **Category:** Art Direction / Editorial Composition | **Type:** `[Subjective Aesthetic]` | **Tier:** `P4` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 01, PASS 02, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `3 / 5 / 5 / 3` ÷ `2 / 2` = `3.90 / 2.00` → **Priority Score: `1.95`**
- **Screen / Component:** Desktop `.game-layout`, `.hero`, `.control-panel`, `.info-panel` (`styles.css:332-358, 1794`)
- **Current Behaviour:** Side panels float alongside the lower half of `"Darkenn"` via `margin-top: clamp(60px, 5.6vw, 80px)`, making side alignment sensitive to hero/selector height.
- **Observed Problem:** Slight arbitrary vertical gap between Hero top, side card tops, and Play/Style pills.
- **Evidence:** `styles.css:357, 1794`; Live Desktop layout measurements (`card top y=81..88`, `board top y=249..259`).
- **Proposed Improvement:** Seat `.hero` cleanly as a centered page-header above the 3-column grid (or lock `.control-panel` / `#play-selectors` / `.info-panel` to one deliberate typographic baseline). *(Flagged `P4` — current composition already tested cleanly, evaluate carefully against `1366×768` height fit!)*
- **Why It Improves Experience:** Gives widescreen desktop monitors an intentional editorial book-spread balance.
- **Relevant Source Files:** `styles.css`, `index.html`
- **Exact Implementation Approach:** Only pursue if `1366×768` vertical budget remains effortless (`POL-006`).
- **Expected Outcome:** Unified left/center/right column horizon line on `>= 1024px`.
- **Estimated Effort:** `2` | **Regression Risk:** `2` | **Dependencies:** Check vertical fit after `POL-006`
- **Acceptance Criteria:** Side card tops align either cleanly with `#play-selectors` or `.board-frame` top without inducing scroll at `1440×900`.
- **Verification Method:** Visual comparison at `1366×768`, `1440×900`, `1920×1080`, `2560×1440`.

### `POL-079` — `[Subjective Aesthetic — APPROVED]` Keep Daily `.footer-band` dark nocturnal slate (`#19232c`) instead of inverting to bright `#c6d4d6`
- **Status:** `DONE` *(Round 13)*
- **Category:** Colour / Atmosphere | **Type:** `[Subjective Aesthetic]` | **Tier:** `P4` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 01, PASS 04, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `3 / 4 / 5 / 4` ÷ `1 / 1` → **Priority Score: `3.85`**
- **Screen / Component:** Daily Mode `.footer-band` (`styles.css:2029-2032`)
- **Current Behaviour:** Daily mode changes `.footer-band` to bright cool `#c6d4d6` along the bottom edge of a deep `#2b3645` slate night backdrop.
- **Observed Problem:** Bright bar at the bottom pulls visual focus downward away from the glowing board.
- **Evidence:** `styles.css:2029-2032`; Live Desktop Daily Lobby screenshot.
- **Proposed Improvement:** Use deep charcoal-slate `#19232c` with subtle `--daily-muted` text and warm gold `.footer-ornament` hairline matching the dark board atmosphere.
- **Why It Improves Experience:** Preserves uninterrupted calm nocturnal immersion during Daily play.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Update `body[data-play-view="daily"] .footer-band` colors cleanly.
- **Expected Outcome:** Quiet dark footer framing Daily Mode cleanly.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Pair contrast check (`>= 4.5:1`)
- **Acceptance Criteria:** Footer text achieves `>= 4.5:1` over `#19232c`; board remains brightest focal region.
- **Verification Method:** Contrast check + screenshot compare in Daily Mode.

### `POL-080` — `[Subjective Aesthetic — APPROVED]` Calm the Twitch button's loud 3D purple drop-shadow to harmonize inside Daily sumi-e overlay
- **Status:** `DONE` *(Round 13)*
- **Category:** Colour / Art Direction | **Type:** `[Subjective Aesthetic]` | **Tier:** `P4` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 01, PASS 04, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `2 / 2 / 4 / 4` ÷ `1 / 1` → **Priority Score: `2.80`**
- **Screen / Component:** `#twitch-signin-btn` (`styles.css:4246-4294`)
- **Current Behaviour:** Twitch button uses a bright glossy purple gradient (`#a658ff -> #772ce8`) with a thick `drop-shadow(0 5px 0 ...)` 3D arcade push bezel.
- **Observed Problem:** Feels visually loud and arcade-like inside Darkenn's tranquil charcoal-and-ink lobby.
- **Evidence:** `styles.css:4246-4294`.
- **Proposed Improvement:** Flatten the glossy 3D bottom drop-shadow bevel cleanly into a crisp matte `#6441a5` / `#772ce8` hairline surface matching Darkenn's quiet card language (still keeping Twitch purple mark & `>= 4.5:1` white text per Twitch brand guidelines!).
- **Why It Improves Experience:** Makes sign-in feel native to Darkenn rather than pasted-in SaaS/streamer chrome.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Remove heavy `drop-shadow` bezel / glossy gradient in `.daily-provider-btn--twitch`, keeping subtle border & calm `:hover`.
- **Expected Outcome:** Cohesive matte Twitch button matching `.daily-provider-btn` weight.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Coordinate with `POL-017`
- **Acceptance Criteria:** White text over matte Twitch purple `>= 5.5:1`; clean visual pairing beside Google Sign-In.
- **Verification Method:** Daily lobby auth screenshot inspection.

### `POL-081` — `[Subjective Aesthetic — APPROVED]` Right-align numeric Leaderboard columns & soften boxed `.score-cell` border inside rounded rows
- **Status:** `DONE` *(Round 13)*
- **Category:** Typography / Table Polish | **Type:** `[Subjective Aesthetic]` | **Tier:** `P4` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 02, PASS 03, PASS 15
- **Scores (`I/F/C/Conf / E/R`):** `2 / 3 / 4 / 4` ÷ `1 / 1` → **Priority Score: `3.05`**
- **Screen / Component:** `leaderboard.html` `.leaderboard-table` (`styles.css:850-920`)
- **Current Behaviour:** Numeric `Taps`, `Par`, and `Ranked time` lack right-alignment consistency with numeric comparison, and `.score-cell` paints a square border box flush inside `14px`-rounded row highlights.
- **Observed Problem:** Slight square-vs-pill tension inside leaderboard rows.
- **Evidence:** `styles.css:850-920`; Live Desktop leaderboard screenshot.
- **Proposed Improvement:** Right-align `Score`, `Grid`, `Taps`, `Par`, and `Ranked time` headers & values cleanly (`Rank` centered, `Player` left), and replace `.score-cell`'s hard box border with clean dark-sage bold tabular typography (or a subtle rounded pill tint).
- **Why It Improves Experience:** Elevates readability and table calm when scanning 100 rankings.
- **Relevant Source Files:** `styles.css`
- **Exact Implementation Approach:** Adjust `text-align` and `.score-cell` borders cleanly in `styles.css`.
- **Expected Outcome:** Effortless vertical column scanning across numbers.
- **Estimated Effort:** `1` | **Regression Risk:** `1` | **Dependencies:** Coordinate mobile widths with `POL-015`
- **Acceptance Criteria:** Numeric columns align cleanly down their right digits across `390px–2560px`.
- **Verification Method:** Browser check on `leaderboard.html`.

### `POL-082` — `[Subjective Aesthetic — APPROVED]` Show `Hall of Calm` below the left Puzzle panel in Casual mode too + add quiet `"Global Leaderboard"` link in Ritual Menu
- **Status:** `DONE` *(Round 13)*
- **Category:** Discoverability / Restraint | **Type:** `[Subjective Aesthetic]` | **Tier:** `P4` | **Target Round:** `Round 13`
- **Relevant Passing Audits:** PASS 01, PASS 09, PASS 16
- **Scores (`I/F/C/Conf / E/R`):** `3 / 2 / 4 / 4` ÷ `1 / 1` → **Priority Score: `3.15`**
- **Screen / Component:** `#leaderboard-card` (`src/ui.js`, `src/main.js`, `styles.css`), `#ritual-menu-popover` (`index.html`, `src/ritualMenu.js`)
- **Current Behaviour:** Clicking `Daily Challenge` is the *only* way to see `Hall of Calm` or reach `leaderboard.html` (`#leaderboard-card` stays hidden whenever `playMode !== "daily"`).
- **Observed Problem:** Casual players cannot view community rankings cleanly alongside Casual play or jump straight to `leaderboard.html` without switching to Daily first.
- **Evidence:** `src/ui.js:99-100`; `index.html:110-138, 560-576`.
- **Proposed Improvement:** Show `Hall of Calm` (`#leaderboard-card`) in **Casual mode too**, anchored cleanly below the left Puzzle panel inside `<aside class="control-panel">` (hidden only during active First Light onboarding), automatically filtering/displaying top 5 Daily rankings for the active puzzle style (`Full Light` or `Half Light`, with cached/non-blocking fetch), AND add a single quiet `"Global Leaderboard"` anchor/action inside `#ritual-menu-popover` between `First Light Tutorial` and the Account divider.
- **Why It Improves Experience:** Gives Casual players calm community presence right under the left Puzzle card (and 1-click Ritual Menu access) while keeping the right `Stats` & board focus serene.
- **Relevant Source Files:** `src/ui.js`, `src/main.js`, `src/ritualMenu.js`, `index.html`, `styles.css`
- **Exact Implementation Approach:** Remove `|| playMode !== "daily"` from `leaderboardCardElement.hidden` in `renderModeToggle` (`ui.js:100`) so `#leaderboard-card` shows whenever `!hidden` (both Casual & Daily), ensure `main.js` refreshes Hall of Calm cleanly for Casual style switches & startup (cached, non-blocking), preserve mobile ordering below Stats (`order: 4`), and add `<a class="ritual-menu-action" href="leaderboard.html" data-ritual-link="leaderboard">Global Leaderboard</a>` inside `#ritual-menu-popover`.
- **Expected Outcome:** Left column displays `Puzzle` card stacked neatly above `Hall of Calm` in Casual mode; vertical desktop layout fits cleanly; Ritual Menu links directly to `leaderboard.html`.
- **Estimated Effort:** `2` | **Regression Risk:** `1` | **Dependencies:** Coordinate desktop vertical space with `POL-006`/`POL-032`/`POL-078` and Ritual Menu Arrow nav (`POL-018`)
- **Acceptance Criteria:** `Hall of Calm` renders cleanly below Puzzle in both Casual Full Light & Half Light (hidden only during onboarding), updates context subtitle/entries when switching style, and remains keyboard-navigable via Ritual Menu.
- **Verification Method:** Browser verification across `1366×768`, `1440×900`, `390×844` in Casual Full Light & Half Light + Daily.
