# Darkenn — Product Quality Scorecard

> Scored honestly against observed code, asset payloads, computed styles, WCAG 2.2 AA math, and live Chromium viewport checks. Target aspiration: **9.5 / 10** without score inflation.

| Dimension | Baseline (R0) | R2 | R4 | R5 | R8 | R11 | R12 | Final (R14) | Justification / What Drives Next Jump |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| First impression | 7.2 | 7.6 | | | | | | | R2: flow footer zero overlap, clean SVG grain; Next: CLS (`POL-036`), `725 KB` icon (`POL-026`) |
| Visual craftsmanship | 6.5 | 7.0 | | | | | | | R2: modal button baseline & close button match; Next: `(i)` overlap (`POL-014`), side align (`POL-032`/`078`) |
| Typography | 6.6 | 6.8 | | | | | | | R2: button wrapping & helper copy wrap fixed; Next: contrast (`POL-017`), `tabular-nums` (`POL-041`), weights (`POL-042`) |
| Visual consistency | 6.0 | 6.3 | | | | | | | R2: `#forfeit-modal` scrim & `#win-modal-close` parity; Next: Daily dark theme (`POL-019`), buttons (`POL-048`) |
| Game board quality | 8.2 | 8.3 | | | | | | | R2: balanced laptop Full/Half scaling & `72dvh` landscape; Next: `.fold-flap` z-order (`POL-028`), wave continuity (`POL-029`) |
| Interaction responsiveness | 7.0 | 7.1 | | | | | | | R2: nickname retained & modal backdrop/close added; Next: `aria-disabled` toast/tooltip (`POL-011`/`012`), `foldInput` (`POL-039`) |
| Animation quality | 7.6 | 7.6 | | | | | | | Next: `.fold-flap` 3D backfaces (`POL-028`), Liquid Light transitions (`POL-029`), modal/flap exits (`POL-037`/`038`) |
| Game feel | 7.7 | 7.8 | | | | | | | R2: close button lets players inspect cleared board; Next: onboarding pause (`POL-050`), audio timing (`POL-053`), unfold cue (`POL-023`) |
| Emotional satisfaction | 7.4 | 7.5 | | | | | | | R2: trap-free clear-state inspection; Next: Daily Practice lobby (`POL-024`), Stage 60 (`POL-077`) |
| Ease of understanding | 6.8 | 6.8 | | | | | | | Next: unfolded-win cue (`POL-023`), visible touch fold tooltips (`POL-011`), Half Light titles (`POL-049`), copy (`POL-060`) |
| Mobile experience | 5.9 | 7.6 | | | | | | | R2: `844×390` & `853×480` stacked cleanly, scrollable modals, `.daily-overlay` zero clip; Next: 320px table (`POL-015`), >=44px targets (`POL-047`) |
| Accessibility | 5.4 | 6.5 | | | | | | | R2: `inert` background + `Tab` traps on both modals + safe `timer.js`; Next: contrast (`POL-016`/`017`), keyboard grids (`POL-013`/`021`) |
| Performance | 6.3 | 6.5 | | | | | | | R2: removed watermark PNG/WebP + unified `timer.js` ESM; Next: image payload trim (`POL-026`/`027`), SVG ink cache (`POL-030`), CLS (`POL-036`) |
| Reliability | 6.8 | 8.2 | | | | | | | R2: timer bounds + `15-W` wrap protection (plus R1 storage/Escape/replay/callback fixes); Next: cross-tab sync & offline guard (`POL-062`) |
| **Overall perceived quality** | **6.8** | **7.3** | | | | | | | Mean across 14 dimensions (`7.26 / 10`), zero inflated scores |
