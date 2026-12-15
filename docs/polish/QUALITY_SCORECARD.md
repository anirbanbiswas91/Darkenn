# Darkenn — Product Quality Scorecard

> Scored honestly against observed code, asset payloads, computed styles, WCAG 2.2 AA math, and live Chromium viewport checks. Target aspiration: **9.5 / 10** without score inflation.

| Dimension | Baseline (R0) | R2 | R4 | R5 | R8 | R11 | R12 | Final (R14) | Justification / What Drives Next Jump |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| First impression | 7.2 | 7.6 | 7.8 | 8.2 | | | | | R5: `(i)` clear, symmetric board center, crisp fonts & stones; Next: CLS (`POL-036`), `725 KB` icon (`POL-026`) |
| Visual craftsmanship | 6.5 | 7.0 | 7.2 | 8.1 | | | | | R5: `0px` center offset, `2px` bars, uncropped lotus, concentric bezel; Next: halo scale (`POL-054`), `1.2px` SVGs (`POL-056`) |
| Typography | 6.6 | 6.8 | 7.3 | 8.5 | | | | | R5: `tabular-nums`, `0px` Hint shift, real weights/italic & metrics, 1-line `"Daily Challenge"`; Achieved strong editorial hierarchy |
| Visual consistency | 6.0 | 6.3 | 7.6 | 8.3 | | | | | R5: favicons/fonts/footer across all 3 pages, scale tokens & `200ms` transitions; Next: `1.2px` vector icons (`POL-056`), buttons (`POL-048`) |
| Game board quality | 8.2 | 8.3 | 8.5 | 8.6 | | | | | R5: symmetric centering & concentric frame; Next: `.fold-flap` z-order (`POL-028`), wave continuity (`POL-029`), proportional halos (`POL-054`) |
| Interaction responsiveness | 7.0 | 7.1 | 7.6 | 7.7 | | | | | R5: Leaderboard Escape/outside close & Try Again; Next: `aria-disabled` (`POL-011`/`012`), window swipe (`POL-039`), eager solve (`POL-044`) |
| Animation quality | 7.6 | 7.6 | 7.6 | 7.8 | | | | | R5: synchronized `200ms` slider & theme transitions; Next: `.fold-flap` (`POL-028`), waves (`POL-029`), modal/flap exits (`POL-037`/`038`) |
| Game feel | 7.7 | 7.8 | 7.9 | 7.9 | | | | | Next: unfolded-win cue (`POL-023`), key press squish (`POL-076`), First Light dark beat (`POL-050`), audio sync (`POL-053`) |
| Emotional satisfaction | 7.4 | 7.5 | 7.7 | 7.9 | | | | | R5: calm theme morph & clear Win Modal score formatting; Next: Practice lobby (`POL-024`), Stage 60 (`POL-077`) |
| Ease of understanding | 6.8 | 6.8 | 7.1 | 7.4 | | | | | R5: transparent base scores & steady `Hint used` indicator; Next: unfolded cue (`POL-023`), touch tooltips (`POL-011`), grid cue (`POL-068`), copy (`POL-060`) |
| Mobile experience | 5.9 | 7.6 | 7.8 | 8.5 | | | | | R5: Choice A 6-col `Taps/Par` leaderboard (`0px` overflow at `320px`) & 1-line `"Daily Challenge"`; Next: tooltip placement (`POL-067`), >=44px targets (`POL-047`) |
| Accessibility | 5.4 | 6.5 | 8.8 | 9.0 | | | | | R5: hidden empty `<thead>`, `role="status/alert"`, Escape/outside `(i)` dismiss; Next: `aria-disabled` feedback (`POL-011`/`012`), reduced motion gaps (`POL-031`) |
| Performance | 6.3 | 6.5 | 6.5 | 6.7 | | | | | R5: fallback font metrics & preserved table rows during reload; Next: image trim (`POL-026`/`027`), SVG ink cache (`POL-030`), CLS (`POL-036`) |
| Reliability | 6.8 | 8.2 | 8.4 | 8.5 | | | | | R5: Leaderboard `Try Again` offline recovery; Next: cross-tab sync & offline guard (`POL-062`) |
| **Overall perceived quality** | **6.8** | **7.3** | **7.7** | **8.1** | | | | | Mean across 14 dimensions (`8.08 / 10`), zero inflated scores |
