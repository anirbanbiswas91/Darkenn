# Darkenn — Product Quality Scorecard

> Scored honestly against observed code, asset payloads, computed styles, WCAG 2.2 AA math, and live Chromium viewport checks. Target aspiration: **9.5 / 10** without score inflation.

| Dimension | Baseline (R0) | R2 | R4 | R5 | R8 | R11 | R12 | Final (R14) | Justification / What Drives Next Jump |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| First impression | 7.2 | | | | | | | | Watermark (`POL-003`), `725 KB` sound icon (`POL-026`), CLS (`POL-036`), `768p` clip (`POL-006`) |
| Visual craftsmanship | 6.5 | | | | | | | | Undefined tokens (`POL-004`), mobile card border (`POL-005`), `(i)` overlap (`POL-014`), cropped art (`POL-057`/`069`) |
| Typography | 6.6 | | | | | | | | Faux-bold weights (`POL-042`), `"Hall of Calm"` serif fallback (`POL-004`), `tabular-nums` (`POL-041`), `--muted` (`POL-017`) |
| Visual consistency | 6.0 | | | | | | | | Daily mixed beige/slate surfaces (`POL-019`), 5 button geometries (`POL-048`), `auth-callback` tokens (`POL-004`) |
| Game board quality | 8.2 | | | | | | | | `.fold-flap` z-order/backface (`POL-028`), `[data-wave]` border/glint snaps (`POL-029`), halo bleed (`POL-054`) |
| Interaction responsiveness | 7.0 | | | | | | | | Disabled toast/tooltip swallows (`POL-011`/`012`), `foldInput` drops (`POL-039`), touch hover (`POL-052`), eager `solveBoard` (`POL-044`) |
| Animation quality | 7.6 | | | | | | | | Heavy SVG filter bloom (`POL-030`), 0ms modal/menu exits (`POL-037`), mid-fold snaps (`POL-038`), theme flashes (`POL-058`) |
| Game feel | 7.7 | | | | | | | | Instant onboarding close (`POL-050`), audio warmup/sync (`POL-053`), folded-win silence (`POL-023`), Stage 60 (`POL-077`) |
| Emotional satisfaction | 7.4 | | | | | | | | Dead solved/closed Daily lobbies (`POL-024`), swallowed share errors (`POL-061`), hidden milestones (`POL-049`) |
| Ease of understanding | 6.8 | | | | | | | | Hidden Half Light stage titles & unlock count (`POL-049`), inert size tabs (`POL-068`), microcopy gaps (`POL-060`) |
| Mobile experience | 5.9 | | | | | | | | Landscape `844×390` clip (`POL-006`), unscrollable modals (`POL-007`), `320px` leaderboard (`POL-015`), `<44px` controls (`POL-047`) |
| Accessibility | 5.4 | | | | | | | | Focus contrast (`POL-016`), text contrast (`POL-017`), Forfeit trap (`POL-007`), `#board` `aria-live` (`POL-013`), Escape ink-trap (`POL-001`) |
| Performance | 6.3 | | | | | | | | `2.85 MB` image weight (`POL-026`/`027`/`069`), duplicate ESMs (`POL-034`), SVG/paint churn (`POL-030`/`048`), CLS (`POL-036`) |
| Reliability | 6.8 | | | | | | | | Storage crashes (`POL-002`), nickname wipe (`POL-009`), First Light replay wipe (`POL-010`), `auth-callback` dead end (`POL-020`) |
| **Overall perceived quality** | **6.8** | | | | | | | | Weighted composite grounded in observed telemetry (mean `6.81 / 10`) |
