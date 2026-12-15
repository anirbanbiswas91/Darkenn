# Darkenn — Product Quality Scorecard

> Scored honestly against observed code, asset payloads, computed styles, WCAG 2.2 AA math, and live Chromium viewport checks. Target aspiration: **9.5 / 10** without score inflation.

| Dimension | Baseline (R0) | R2 | R4 | R5 | R8 | R11 | R12 | Final (R14) | Justification / What Drives Next Jump |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| First impression | 7.2 | 7.6 | 7.8 | 8.2 | 8.3 | 8.5 | | | R11: calm First Light focus without empty Stats/disabled Next Stage noise; Next: CLS (`POL-036`), `725 KB` icon (`POL-026`) |
| Visual craftsmanship | 6.5 | 7.0 | 7.2 | 8.1 | 8.6 | 8.7 | | | R11: rectangular Daily button parity & balanced mobile onboarding framing |
| Typography | 6.6 | 6.8 | 7.3 | 8.5 | 8.5 | 8.5 | | | R11: subtle `leaderboard.html` subtitle preserved cleanly without hydration overwrite |
| Visual consistency | 6.0 | 6.3 | 7.6 | 8.3 | 8.7 | 8.8 | | | R11: unified Google button geometry & consistent `@media (hover: hover)` interactive styling |
| Game board quality | 8.2 | 8.3 | 8.5 | 8.6 | 9.0 | 9.0 | | | R11: expanded narrow-phone `7×7`/`8×8` board width allowance |
| Interaction responsiveness | 7.0 | 7.1 | 7.6 | 7.7 | 8.5 | 8.7 | | | R11: `touch-action: manipulation`, `user-select: none`, no sticky mobile hover states, anchored `.ritual-menu-popover` |
| Animation quality | 7.6 | 7.6 | 7.6 | 7.8 | 8.8 | 8.8 | | | R8: GPU `#ink-overlay`, compositor keyframes, `90ms` squish, symmetric exit transitions |
| Game feel | 7.7 | 7.8 | 7.9 | 7.9 | 8.4 | 8.6 | | | R11: crisp touch release & clean First Light onboarding focus; Next: audio/vibration polish check in R14 |
| Emotional satisfaction | 7.4 | 7.5 | 7.7 | 7.9 | 8.2 | 8.3 | | | R11: distraction-free onboarding & steady background behind About modal |
| Ease of understanding | 6.8 | 6.8 | 7.1 | 7.4 | 8.2 | 8.5 | | | R11: First Light guide & `Before -> After` live directly above mobile tutorial board |
| Mobile experience | 5.9 | 7.6 | 7.8 | 8.5 | 8.8 | 9.1 | | | R11: all non-grid targets `>= 44px` across phones/tablets, no sticky hovers, anchored menu, hero-safe onboarding order |
| Accessibility | 5.4 | 6.5 | 8.8 | 9.0 | 9.3 | 9.4 | | | R11: WCAG 2.2 AA `>= 44×44px` targets verified across `320px–900px` + `html.is-about-open` scroll lock |
| Performance | 6.3 | 6.5 | 6.5 | 6.7 | 7.5 | 7.7 | | | R11: dropped `backdrop-filter: blur(12px)` from opaque cards; Next: `-2 MB` asset trim & lazy solver (`POL-026`, `POL-044`) |
| Reliability | 6.8 | 8.2 | 8.4 | 8.5 | 8.6 | 8.7 | | | R11: `html.is-about-open` scroll-lock sync & stable leaderboard subtitle; Next: cross-tab/offline (`POL-062`) |
| **Overall perceived quality** | **6.8** | **7.3** | **7.7** | **8.1** | **8.5** | **8.7** | | | Mean across 14 dimensions (`8.66 / 10`), zero inflated scores |
