# Manual Verification Guide

> Darkenn has **no automated tests**. This is how you verify a change is correct — by hand, in a browser,
> reproducibly. Each ticket in [Tickets.md](Tickets.md) points to a section here. Existing QA notes:
> [launch-smoke-test.md](launch-smoke-test.md) and [launch-smoke-test-results.md](launch-smoke-test-results.md).

## Setup

```bash
cd darkenn
python -m http.server 8000 --bind 127.0.0.1
# open http://127.0.0.1:8000
```

**Hard-refresh after any asset change** (Ctrl/Cmd-Shift-R) — and confirm the `?v=` cache-bust token was
bumped, or you may be testing stale CSS/JS.

### Useful console resets

```js
localStorage.removeItem('darkenn:onboarding:v1')   // replay the First Light tutorial (then reload)
localStorage.clear()                                // wipe ALL Darkenn local data (bests, prefs)
localStorage.getItem('darkenn:sound:v1')            // inspect mute pref
```

### Emulate reduced motion

DevTools → Command palette (Ctrl/Cmd-Shift-P) → *"Emulate CSS prefers-reduced-motion"* → `reduce`.
Or DevTools → Rendering panel → "Emulate CSS media feature prefers-reduced-motion".

### Always also check

- **Console is clean** — no errors/warnings during the flow (DevTools → Console).
- **Mobile viewport** — DevTools device toolbar (e.g. iPhone) for any layout/touch change.
- **Keyboard** — Tab to focus, Enter/Space to activate buttons and cells.

---

## Part 1 — Live features (regression checks)

Run these after any change near gameplay, to confirm nothing regressed.

### Core loop
1. Tap a lit tile → it and its orthogonal neighbours flip; changed tiles bounce.
2. `Moves` increments; `Timer` starts on the **first** tap and ticks each second.
3. Clear the board → ink bloom → win modal with correct grid/difficulty/moves/time.
4. Edges/corners flip only their in-bounds neighbours.

### Grid & difficulty
- Each grid 3×3…7×7 renders square and solvable; switching size/difficulty starts a fresh puzzle and
  resets moves/timer.
- Harder levels start with visibly more lit cells.

### Hint
- Hint highlights one cell; the highlighted cell is part of an optimal solution.
- Using a hint **freezes the timer** and tags the run; the win shows "hint used" and the run does **not**
  set a personal best.

### Personal bests / stats
- First clean solve of a bracket sets Best Moves / Best Time; a worse later run doesn't overwrite; a
  better one does. `Total Solved` increments on every solve. Values survive reload.

### Onboarding (First Light)
- After the console reset + reload, the tutorial appears once.
- The live game grid is never rendered above or behind the First Light intro.
- The anti-diagonal tutorial starts with top-right, center, and bottom-left lit.
- Each 4-second preview holds the untouched board for 0.5 seconds, then shows target emphasis → Tap/press
  → target dim → lit-neighbour dim → unlit-neighbour glow → completed hold → shared reset.
- The highlighted target stays tappable throughout the preview; wrong tiles do not change the board.
- 3-move guided solve (center → top-right → bottom-left) completes → "You're ready" → Start Darkenn
  hands off to a normal puzzle; tutorial doesn't reappear on next reload.
- **Reduced motion:** preview is a static readable frame, no loop, no bounce — rule still clear.

### Sound
- Default on. Tile/solve/start cues play. Mute toggle flips state and **persists** across reload. Toggle
  sits in the website's top-right header corner. Scroll past the header and confirm it leaves the
  viewport instead of floating over the board, controls, setup cards, or stats.

### Ritual menu and About Darkenn
- The top-right ritual menu and sound control are two separate, keyboard-focusable 44px buttons.
- Open the ritual menu, then close it with its trigger, an outside click, and Escape.
- `About Darkenn` opens a dialog with the enso, approved game/mathematics/Daily/privacy/terms/contact
  copy, creator credit, working `hello@darkenn.com` email link, and cropped lotus. Close it with X,
  backdrop click, and Escape.
- The About header reads `Darkenn` first, followed by `The quiet mathematics of light`.
- Tab and Shift+Tab remain inside the About dialog. Closing restores focus to the ritual-menu trigger.
- At 390px wide, the dialog scrolls internally, the page behind it does not scroll, and no text or
  controls overflow.
- Complete onboarding, then choose `First Light Tutorial`. The existing three-step tutorial opens
  without deleting `darkenn:onboarding:v1`; exiting it returns to a fresh Casual puzzle.
- After this feature is rebased into the Daily stack, start a Daily run and confirm both menu actions
  stay focusable, expose `aria-disabled="true"`, and only show
  `Finish or forfeit the Daily Challenge first.` without changing Daily state.

### Share
- Win modal Share uses the native sheet where available, else copies a URL with `?grid=&difficulty=` and
  shows the "Copied" toast. Opening that URL hydrates the right grid/difficulty, then the params clear
  from the address bar.

---

## Part 2 — Daily Challenge ticket checks

### §Daily-B1 — Mode selector
- A Casual/Daily selector is visible near setup; default Casual. Selecting Daily then back to Casual
  leaves Casual behaving exactly as before. Switching mode resets moves/timer/board.

### §Daily-B2 — Pre-start gate
- In Daily, the board is **hidden** with the Daily copy and a **Start Challenge** button. The board
  reveals only after Start. Hint is disabled in Daily; still enabled in Casual.

### §Daily-B3 — Deterministic puzzles
- Note the Daily board for a given date/grid/difficulty. Reload → identical board. Change difficulty or
  grid → different board. Change the date (or temporarily the key) → different board. Casual remains
  random each new puzzle.

### §Daily-B4 — Millisecond timer
- Daily timer starts **on reveal**, not on first tap, and can't double-start (spam Start). Win modal
  shows `s.ms` (e.g. `42.37s`). Casual still starts on first tap and shows `mm:ss`. Local bests still work.

### §Daily-B5 — Move sequence
- After a Daily solve, inspect `state.moveSequence` (temporary `console.log` or debugger) — it equals the
  exact indices you tapped, in order. Empty before Start and in Casual.

### §Daily-B6 — Completion payload
- On a clean Daily win, the assembled payload has correct mode/puzzle_key/grid/difficulty/move_sequence/
  time_ms and `used_hint:false`. `localStorage` shows `darkenn:daily:v1:<date>:<grid>:<difficulty>` and
  "completed today" survives reload. A tutorial run never produces a Daily payload. Casual stats
  unchanged.

---

## Part 3 — Leaderboard ticket checks

### §LB-C1 — Schema/RLS
- In Supabase SQL editor: tables/indexes/policies exist. Public `select` on `scores` works; a direct anon
  `insert` is **rejected** by RLS.

### §LB-C2 — Anon key
- With the publishable key set, run in console:
  `import('/src/scoreSubmission.js').then(m => m.testConnection())` → logs a successful read, no error.

### §LB-C3 — Submit Edge Function
- A valid Daily payload upserts a row and returns score + rank. Tampered payloads are rejected: an
  unsolved `move_sequence`, an impossible `time_ms` (< `max(300, moves×120)`), `grid_size:3`, or
  hint/solver flags. Re-submitting a better run updates the same row (personal-best upsert); a worse run
  doesn't.

### §LB-C4 — Submit modal
- Modal appears **only** after a clean Daily win at 4×4+. It never appears for Casual, 3×3, or
  hint/solver runs. Submitting shows the returned rank; nickname is remembered next time; "Not now"
  dismisses cleanly.

### §LB-C5 — Leaderboard panel
- Panel shows real rows for the current bracket, ordered fewest-moves then fastest-time, with the right
  `grid · difficulty · date` label. Empty bracket shows the empty state; 3×3 shows the practice-only
  copy; offline/error degrades gracefully (no crash, no spinner-forever).

---

## Recording results

For anything beyond a trivial fix, jot a short pass/fail note (date, branch, what you checked) — mirror
the style of [launch-smoke-test-results.md](launch-smoke-test-results.md). It's the closest thing to a
test log this project has.
