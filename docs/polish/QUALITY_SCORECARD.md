# Darkenn — Product Quality Scorecard

> Scored honestly against observed code, asset payloads, computed styles, WCAG 2.2 AA math, and live Chromium viewport checks. Target aspiration: **9.5 / 10** without score inflation.

| Dimension | Baseline (R0) | R2 | R4 | R5 | R8 | R11 | R12 | Final (R14) | Justification / What Drives Next Jump |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| First impression | 7.2 | 7.6 | 7.8 | 8.2 | 8.3 | 8.5 | 8.8 | | R12: `0px` mode-switch board jump, matching SVG `#sound-toggle`, `-820 KB` removed sound/duplicate art |
| Visual craftsmanship | 6.5 | 7.0 | 7.2 | 8.1 | 8.6 | 8.7 | 8.9 | | R12: cohesive `[≡] [🔊]` paper pills, standalone SVG `auth-callback.html`, crisp in-overlay grid picker; Next: R13 P4 art polish |
| Typography | 6.6 | 6.8 | 7.3 | 8.5 | 8.5 | 8.5 | 8.5 | | R11: subtle `leaderboard.html` subtitle preserved cleanly without hydration overwrite |
| Visual consistency | 6.0 | 6.3 | 7.6 | 8.3 | 8.7 | 8.8 | 9.0 | | R12: top-right corner tools unified, steady `.board-frame` height across modes, non-destructive table updates |
| Game board quality | 8.2 | 8.3 | 8.5 | 8.6 | 9.0 | 9.0 | 9.0 | | R12: lazy `solveBoard` & memoized `renderFoldPicker` eliminate per-tap CPU work |
| Interaction responsiveness | 7.0 | 7.1 | 7.6 | 7.7 | 8.5 | 8.7 | 8.9 | | R12: `O(1)` 1s `renderTimer` ticks, memoized `renderFoldPicker`, lazy GF(2) solver, zero GSI button tear-down on grid clicks |
| Animation quality | 7.6 | 7.6 | 7.6 | 7.8 | 8.8 | 8.8 | 8.8 | | R8: GPU `#ink-overlay`, compositor keyframes, `90ms` squish, symmetric exit transitions |
| Game feel | 7.7 | 7.8 | 7.9 | 7.9 | 8.4 | 8.6 | 8.7 | | R12: instant Casual tap cadence without per-tap solver overhead or leaderboard loading flicker |
| Emotional satisfaction | 7.4 | 7.5 | 7.7 | 7.9 | 8.2 | 8.3 | 8.4 | | R12: serene `auth-callback` landing (`6` requests) and steady Daily Lobby overlay; Next: R13 Casual Hall of Calm (`POL-082`) |
| Ease of understanding | 6.8 | 6.8 | 7.1 | 7.4 | 8.2 | 8.5 | 8.5 | | R12: clean failed-reconnect `render()` error feedback |
| Mobile experience | 5.9 | 7.6 | 7.8 | 8.5 | 8.8 | 9.1 | 9.2 | | R12: `0` desktop stones download on `<= 560px` & clean `390×844` Daily size picker inside overlay |
| Accessibility | 5.4 | 6.5 | 8.8 | 9.0 | 9.3 | 9.4 | 9.4 | | R12: `aria-busy` non-destructive table updates + vector sound icon semantics |
| Performance | 6.3 | 6.5 | 6.5 | 6.7 | 7.5 | 7.7 | 8.8 | | R12: `-820 KB` removed assets, `-400 KB` callback trim, `0` sessionless `esm.sh` load, `<link rel="modulepreload">`, `_headers`, lazy solver; Next: WebP tight-crop (`POL-069`) |
| Reliability | 6.8 | 8.2 | 8.4 | 8.5 | 8.6 | 8.7 | 9.0 | | R12: `?v=` parity enforced (`releaseCacheParity.test.mjs`), `Date.now()` rollover guard, `60s` polling cooldown, GSI error reset |
| **Overall perceived quality** | **6.8** | **7.3** | **7.7** | **8.1** | **8.5** | **8.7** | **8.9** | | Mean across 14 dimensions (`8.85 / 10`), zero inflated scores |
