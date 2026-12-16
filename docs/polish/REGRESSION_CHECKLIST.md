# Darkenn — Polish Sprint Regression Checklist

Verify every applicable item before closing each round commit on `feature/product-polish-sprint`:

## 1. Automated Verification
- [x] `vm.SourceTextModule` strict ESM parse passes on every shipped/dev `.js` module (`49/49`).
- [x] `git diff --check` passes with no whitespace errors.
- [x] `node --test tests/*.test.mjs prototypes/liquid-light/*.test.mjs` passes (`271` passed, `0` failed, `0` skipped).
- [x] `tests/releaseAssets.test.mjs` confirms `.assetsignore` matches HTML/CSS/JS/`_headers` asset graph cleanly.
- [x] `tests/releaseCacheParity.test.mjs` confirms `?v=` token parity and `_headers` cache policy.
- [x] `tests/releaseHardening.test.mjs` passes (no client secrets, dormant `supabase.js`/`scoreSubmission.js` preserved).

## 2. Competitive & Rule Invariants
- [x] Pure gameplay modules (`board.js`, `solver.js`, `puzzleGenerator.js`, `fullLightCampaign.js`, `foldGame.js`, `foldGeometry.js`, `foldView.js`, `foldHints.js`, `rankedScore.js`, `rankedDaily.js`, `state.js`) keep zero DOM access.
- [x] Puzzle boards, `par`, `targetTaps`, move/tap counters, Ranked Daily start/submit DTOs, and timer ms math remain 100% unchanged.
- [x] Existing `localStorage` keys (`darkenn:campaign:full-light:v1`, `darkenn:campaign:half-light:v1`, `darkenn:onboarding:v1`, `darkenn:sound:v1`, `darkenn:auth:v1`) remain backwards-compatible.
- [x] No visual hint or UI prompt exposes hidden server/board information in Ranked Daily.

## 3. Caching & Assets (`AGENTS.md` Rule 2)
- [x] Every modified CSS or JS file has its `?v=` query token bumped across all importing HTML/JS files in the same commit (`?v=polish-r13`).
- [x] `docs/Repo_Current_State.md`, `docs/Manual_Verification_Guide.md`, `docs/Known_Issues_And_Followups.md`, and `AGENTS.md` stay accurate to shipped code.

## 4. Browser & Reduced Motion Verification (Rounds touching UI/Motion/Mobile/A11y)
- [x] Zero console errors or failed HTTP requests (`>= 400`) on `127.0.0.1:8000` (`/` & `/leaderboard.html` & `/auth-callback.html`).
- [x] `prefers-reduced-motion: reduce` respects zero unintended transforms/animations and retains clear static cues.
- [x] Responsive checks across `320×568`, `360×800`, `390×844`, `844×390`, `768×1024`, `853×480`, `1366×768`, `1440×900`, `1920×1080`, `2560×1440` (`0` horizontal overflow).
