# Darkenn — Full Design Document

> The product and design source of truth: **what Darkenn is, why, and where it's going.** For *how it's
> built*, see [MVP_Technical_Design.md](MVP_Technical_Design.md). For *what exists today*, see
> [Repo_Current_State.md](Repo_Current_State.md). For *execution*, see [Tickets.md](Tickets.md).

## 1. One-liner

Darkenn is a calm, premium **Lights Out** puzzle: tap a tile, it flips itself and its four orthogonal
neighbours; turn every light off to win. Every board is guaranteed solvable.

## 2. Vision & design pillars

Darkenn competes on **feel**, not feature count. Three pillars guide every decision:

1. **Calm over flashy.** Muted ink-and-stone palette, slow ease-in-out motion, soft audio, generous
   whitespace. No score popups screaming, no aggressive timers, no dark patterns. Animations are
   single, readable beats — never strobe.
2. **Fair and honest.** Puzzles are always solvable. The solver computes a true minimum-move count.
   Hints are free but transparently flag a run. The (future) leaderboard is server-verified so the
   numbers mean something.
3. **Frictionless and accessible.** Loads instantly (static, no build), works offline-ish, plays on
   touch and keyboard, and fully honours `prefers-reduced-motion`. The first 20 seconds teach the rule
   without a wall of text.

**Non-goals:** real-money mechanics, ads at launch, accounts-required play, social feeds, or anything
that compromises the calm.

## 3. Core mechanics

- **The toggle rule:** tapping cell *i* flips *i* and its up/down/left/right neighbours (a plus shape).
- **Win condition:** all cells off.
- **Grid sizes:** 3×3, 4×4, 5×5, 6×6, 7×7.
- **Difficulty** rises through authored stages in Casual and is set by the private board policy in Daily.
- **Solvability** is validated against the actual tap rules. Full Light uses a GF(2) solver for optimal
  hints and exact par. Ranked Half Light uses separate offline par verification.
- **Hints:** highlight the next optimal cell. Using a hint freezes the timer and marks the run so it
  can't set a personal best or (later) a leaderboard score.

## 4. Modes

### 4.1 Casual

Full Light and Half Light each have a separate 60-stage campaign per grid size. A clear opens the
next stage and the twelfth distinct clear on a grid opens the next size in that style. The timer
starts on the first tap. Hints are available and results stay in the campaign on that browser.

> Practice freely. Hints allowed. Personal records only.

### 4.2 Daily Challenge

Everyone in the same UTC date, style and grid bracket solves the same puzzle. Players choose a grid.

- Puzzle is **hidden until the player taps "Start Challenge."**
- Timer starts on reveal (not on first click) and runs in **milliseconds**.
- **No hints, no solver** — leaderboard fairness.
- The run records its **move sequence** for server-side replay validation.
- The server reveals the committed board on Start and validates the actual actions before scoring.

> Same puzzle for everyone. No hints. No solver. One clean run.

### 4.3 Half Light

Half Light spans 4×4 through 8×8 in the homepage game. The opening
12 puzzles teach the individual creases. From puzzle 13, players can combine both folds to stack
up to four lights per position. A tap flips every layer of the visible cross. Moves count taps,
targets are advisory, and a dark folded board is confirmed by unfolding both sides.

Each solve unlocks the next puzzle. Players can replay completed puzzles and continue their chapter
on the same browser. Hints mark one action based on the current board. The mode is playable signed
out, with chapter progress and best moves kept locally.

See [Half Light mode](MVP_Technical_Design.md#half-light-mode) for the integration design.

### 4.4 Mode positioning

| Surface | Purpose | Leaderboard-eligible? |
|---|---|---|
| Casual mode | practice, personal stats | No |
| 3×3 (any mode) | onboarding / First Light / sprint feel | **No** — too short, too many ties |
| Daily Challenge (4×4+) | fair competition | **Yes** |
| Half Light | ordered chapter, personal progress | No |
| Future fixed challenge packs | curated seeded puzzles | Optional, later |

## 5. Daily puzzle identity

Each date has a private board for every available size in both styles. Each style allows one ranked
attempt per account, grid, and UTC date. A published board is immutable and stores its generator and scoring versions. Today’s
unranked Practice uses a different board. The private 4×4 Full Light catalogue cycles through 32 boards.

## 6. Scoring & ranking (leaderboard model)

Each style (`Full Light` and `Half Light`) shares a single global leaderboard across all UTC dates and grid sizes. Sort by `score DESC`, `time_ms ASC`, `moves ASC`, `completed_at ASC`, then stable attempt ID. The displayed score normalizes grid difficulty, move efficiency, and time.

```
FINAL_SCORE     = round(BASE_SCORE × move_efficiency × time_efficiency)
move_efficiency = min_possible_moves / actual_moves      (1.0 = perfect)
time_efficiency = 1 / log2(time_secs + 2)                (time_secs = time_ms / 1000)
```

| Grid | Base score |
|---|---:|
| 4×4 | 15,000 |
| 5×5 | 22,000 |
| 6×6 | 30,000 |
| 7×7 | 40,000 |
| 8×8 Half Light | 50,000 |

**Score is always computed server-side** in the Daily model — never trust the client for score,
min-moves, solved-state, or hint/solver flags.

## 7. Anti-cheat philosophy

The server timestamps the run and validates numbered actions against the committed board and account.
It scores a solution using the private verified par. The puzzle author evaluates physical chase
strategies as a difficulty filter. See the [Half Light research](Half_Light_Mathematical_Research.md)
for that model’s scope and limits.

## 8. Time measurement

Store **milliseconds** as the authoritative value (`time_ms`). Display is human-friendly:
stats panel `00:42`, win modal & leaderboard `42.37s`. Casual mode may keep its current
seconds-granularity display; Daily requires ms precision for tie-breaking.

## 9. Onboarding ("First Light")

A one-time, in-board tutorial that teaches the toggle rule by *showing* it. It runs a calm looping
preview (lit neighbours dim, dark neighbours glow, a "Tap" beat on the target) then guides a 2-move
solve on a fixed 3×3 board. It owns its own DOM and state, never touches the real game, and degrades to
a static, readable frame under reduced motion. Copy is minimal and warm. Gated by
`darkenn:onboarding:v1` so it shows once.

## 10. Aesthetics & audio

- **Visual:** Cormorant Garamond display + Inter UI; ink/charcoal board on a warm stone background; gold
  glow for lit tiles; zen ornaments (bamboo, mist, stones, lotus). Win = an ink-bloom bloom.
- **Audio:** three subtle cues — tile toggle, puzzle solved (dark-wave calm), session start — at low
  volume, lazily loaded after the first gesture, behind a sticky mute toggle (default on).
- **Motion:** every animation is a single readable beat with an ease-in-out feel; all have a
  reduced-motion fallback.

## 11. Accessibility

Keyboard-operable buttons; `aria-label`/`aria-pressed` on cells; `aria-live` on stats and hints; focus
handoff on phase changes; full `prefers-reduced-motion` coverage; colour choices kept legible. The
lesson and feedback never depend on motion or colour alone.

## 12. Future roadmap (beyond Daily MVP)

Ordered by likely value:

1. **Daily Challenge mode** (the next epic — see Tickets PR1–PR4).
2. **Global leaderboard** built on Daily: Supabase schema + RLS, submit Edge Function, submit modal,
   leaderboard UI (Tickets PR5–PR7).
3. **Share result card** — spoiler-free daily result text for organic growth.
4. **Streaks & daily archive** — retention loops.
5. **Player profiles / accounts** — Supabase Auth + Google OAuth, link anonymous → signed-in.
6. **Country leaderboards** — via Cloudflare `CF-IPCountry`.
7. **Premium Hardcore tier** (no hints, separate board) — the considered monetisation lever, post-launch.
8. **PWA / offline** — manifest + service worker.

## 13. Monetisation (directional, not launch)

Keep hints free at launch (retention). No ads pre-monetisation. Future levers: Ko-fi
donations/membership, a premium Hardcore mode with its own leaderboard. No real-money gameplay
mechanics. Decisions here are deliberately deferred until retention is proven.

## 14. Source roadmaps

This document consolidates two longer planning docs kept outside the code repo:
*Darkenn Daily Puzzle Product Roadmap* and *Darkenn Global Leaderboard — Revised Implementation Plan*.
Where they conflict with older notes (the *Game Dev Master Doc*), **this document and the Tickets win**,
because they reflect the Daily-first decision. See [Repo_Current_State.md](Repo_Current_State.md#-design-drift-to-know-about)
for the specific code-vs-target deltas.
