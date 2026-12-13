# Liquid Light selection study

Start a static server in the repository root and open `/prototypes/liquid-light/`.
The examples use public puzzles only. For a direct comparison, append
`?scenario=inward#frames` or `?scenario=mixed&layout=both&size=8#frames`.
The static sheet repeats the last logical tap from its clean starting board.
In live playback, overlapping taps keep the in-flight spatial illumination instead.

## Selected animation

Open [Luminous Wave](./?study=final) for a single board at 450 ms and 1×. The demo
opens on the zoomed double fold of 8×8 Stage 3, paused during a top-right tap.
Press Replay, then try 0.25×. Zoom toggles the full sheet.

Every layout uses Directional Flow with Shared Edge Glow. Compare the folded example with
[Full Light](./?study=final&layout=full&size=7&scenario=outward) and
[flat Half Light](./?study=final&layout=none&size=7&scenario=outward). One line per affected
neighbor starts fading in over the bulbs after 31.5 ms at the default duration.

In the opening example, light flows up from the lower stack and left into the stack gaining
lit bulbs. In the
[7×7 mixed example](./?study=final&layout=both&size=7&scenario=mixed), all four neighbors
keep two lit bulbs each. The lines shimmer in place while curved waves pass through the layers.
Each affected border gets a soft golden glow in every layout.

The game uses the selected animation in both styles in Casual, Daily Challenge and Practice.
The [game checks](../../docs/Manual_Verification_Guide.md#luminous-wave-in-the-game) cover live
input and the win sequence. The comparison page and its controls stay local.

## Folded Light

Open [the folded study](./?study=folded) for Luminous Wave on Half Light stacks.
The starting frame is 220 ms into a top-right tap on the double-folded 8×8 Stage 3.
Choose Zoom to enlarge the folded quarter. Choose 0.25× and Replay to see the
movement. The two desktop heading menus change the comparison in place. Phones
have four style buttons. Selecting a style preserves the current frame.

- **Original** connects individual bulbs.
- **Outward Pulse** sends one pulse toward every affected neighbor.
- **Directional Flow** moves toward a neighbor that gains lit bulbs and away from one
  that loses them. A balanced neighbor shimmers in place.
- **Shared Edge Glow** illuminates the boundary without suggesting a direction.

Compare [Pulse and Flow](./?study=folded&pair=ab) or
[all four at seven timestamps](./?study=folded#frames).
The settings, stress tests and examples stay in this local preview.

### Folded 8×8 timing on 12 December 2026

In the in-app browser, the 100-tap stress test used seeded random positions, a
requested 50 ms interval, 500 ms duration, 1× speed and the full sheet. Desktop
combined work includes a shared illumination pass, which is charged to the first
column. Compare total work for three boards, or measure styles individually on
the narrow viewport. The numbers are local observations and vary with browser load.

| CSS viewport | Visible styles | Mean fps | p95 drawing work |
| --- | --- | ---: | ---: |
| 1280 px | Original, Pulse, Glow | 21–23 | 2.5–4.3 ms |
| 1280 px | Original, Pulse, Flow | 24 | 2.5 ms |
| 320 px | Original | 54 | 1.2 ms |
| 320 px | Outward Pulse | 53 | 1.3 ms |
| 320 px | Directional Flow | 55 | 1.6 ms |
| 320 px | Shared Edge Glow | 54 | 1.4 ms |

The three-board stress run fell short of smooth 60 Hz playback. The 320 px
measurements use a resized browser on the same machine. Physical phone and
production performance remain unverified.

## First comparison

Luminous Wave was selected for the folded study. The original assessment follows.

Start with **Liquid Transfer at 500 ms**. Check Inward at 200–300 ms for the shape of
the four streams, then try rapid taps on Mixed. A keeps the individual bulbs readable
and shows the source of the incoming light. B has broader, rounder connections, which
can dominate small stacks. C has soft edges that make the change in direction subtler.

For A, keep curvature 0.32, merge radius 0.20, boundary softness 0.065 and neck radius
0.08 of a normal bulb radius. Drain over 40–355 ms and fill over 120–450 ms. The test
isolates absorption so the production ink bloom does not hide the last frames. Its
180 ms lead time applies to winning taps in the game.

## Local measurements on 12 December 2026

The in-app browser ran 100 seeded random presses from Outward at a requested 50 ms
interval, 500 ms duration and 1× speed. The desktop comparison ran all variants
together. Each narrow viewport run displayed a single variant. These are browser
measurements on one computer. They do not establish physical phone performance.

| Viewport and board | Variant | Mean fps | p95 drawing work | p95 frame interval | Estimated misses at 60 Hz |
| --- | --- | ---: | ---: | ---: | ---: |
| 1016 px, Full Light 3×3 | All three | 60 | 5.00 ms | 20.90 ms | 1 |
| 320 px, Half Light 8×8 double fold | Liquid Transfer | 58 | 3.90 ms | 23.00 ms | 8 |
| 320 px, Half Light 8×8 double fold | Metaball Fluid | 57 | 2.60 ms | 23.10 ms | 7 |
| 320 px, Half Light 8×8 double fold | Luminous Wave | 56 | 2.70 ms | 25.20 ms | 21 |

Desktop p95 work per view measured 2.50, 1.90 and 1.50 ms in A, B, C order.
Per-view percentiles are measured independently. The measurements cover the JavaScript
paint calls. Setup, input handling and later browser compositing are outside those calls.
Frame intervals include browser scheduling. The narrowest four-layer bulb was 11.16 CSS px.

Run `node --test` from the repository root. The renderer tests use a stub drawing
surface to exercise interruption, cleanup and static fallback. The browser comparison
is the visual check. Physical devices, live ranked reconciliation and release validation
remain open for the selected production implementation.
