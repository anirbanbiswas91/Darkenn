# Darkenn — Polish Sprint Regression Checklist

Verify every applicable item before closing each round commit on `feature/product-polish-sprint`:

## 1. Automated Verification
- [ ] `node --check` passes on every edited `.js` module.
- [ ] `git diff --check` passes with no whitespace errors.
- [ ] `node --test tests/*.test.mjs prototypes/liquid-light/*.test.mjs` passes (`0` failures, `0` skipped).
- [ ] `tests/releaseAssets.test.mjs` confirms `.assetsignore` matches HTML/CSS/JS asset graph cleanly.
- [ ] `tests/releaseHardening.test.mjs` passes (no client secrets, dormant `supabase.js`/`scoreSubmission.js` preserved).

## 2. Competitive & Rule Invariants
- [ ] Pure gameplay modules (`board.js`, `solver.js`, `puzzleGenerator.js`, `fullLightCampaign.js`, `foldGame.js`, `foldGeometry.js`, `foldView.js`, `foldHints.js`, `rankedScore.js`, `rankedDaily.js`, `state.js`) keep zero DOM access.
- [ ] Puzzle boards, `par`, `targetTaps`, move/tap counters, Ranked Daily start/submit DTOs, and timer ms math remain 100% unchanged.
- [ ] Existing `localStorage` keys (`darkenn:campaign:full-light:v1`, `darkenn:campaign:half-light:v1`, `darkenn:onboarding:v1`, `darkenn:sound:v1`, `darkenn:auth:v1`) remain backwards-compatible.
- [ ] No visual hint or UI prompt exposes hidden server/board information in Ranked Daily.

## 3. Caching & Assets (`AGENTS.md` Rule 2)
- [ ] Every modified CSS or JS file has its `?v=` query token bumped in all importing HTML/JS files in the same commit.
- [ ] `docs/Repo_Current_State.md` and `docs/Manual_Verification_Guide.md` stay accurate when UI behavior changes.

## 4. Browser & Reduced Motion Verification (Rounds touching UI/Motion/Mobile/A11y)
- [ ] Zero console errors or failed HTTP requests (`4xx`/`5xx`) on `127.0.0.1:8000` (`/` & `/leaderboard.html` & `/auth-callback.html`).
- [ ] `prefers-reduced-motion: reduce` respects zero unintended transforms/animations and retains clear static cues.
- [ ] Responsive spot checks across `320×568`, `390×844`, `844×390`, `768×1024`, `1366×768`, `1440×900`.
