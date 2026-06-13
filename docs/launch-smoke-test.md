# Darkenn — Launch Smoke Test

**Version:** casual solo launch  
**Target time:** ~25 minutes  
**Browsers to cover:** Chrome (desktop) + Chrome or Safari (mobile)  
**Server:** `cd darkenn && python -m http.server 8000 --bind 127.0.0.1` → http://127.0.0.1:8000

Mark each item **PASS**, **FAIL**, or **SKIP** as you go.

---

## Launch blockers

Stop deployment immediately if any of these are true:

- [ ] Red errors in the browser console during normal gameplay
- [ ] Network request to `supabase.co` fires at any point during casual play
- [ ] Win modal does not appear after solving a puzzle
- [ ] Board cells do not toggle on click (game is unplayable)
- [ ] Page is blank or crashes on load in Chrome or Safari mobile
- [ ] Timer never starts or never stops
- [ ] "New Puzzle" button produces an unsolvable board (check: solver returns null for the generated puzzle — use `import('/src/solver.js').then(m => console.log(m.solveBoard(window._state?.board, window._state?.gridSize)))` in console)

---

## 1. Fresh page load

- [ ] Page loads without a blank screen or JS error
- [ ] Title shows **Darkenn** in the browser tab
- [ ] Zen background art (bamboo, mist, stones) renders correctly
- [ ] Left panel: **Grid Size** and **Difficulty** selectors visible
- [ ] Left panel: **Global Leaderboard** card visible with **Hall of Calm** and a top-five preview
- [ ] Right panel: **New Puzzle**, **Reset**, **Hint** buttons visible
- [ ] Right panel: **Stats** shows Moves `0`, Timer `00:00`, Best Moves `—`, Best Time `—`, Total Solved `0`
- [ ] **Onboarding tutorial** appears on first visit (a locked board with "Tap a light" prompt)

---

## 2. Onboarding tutorial

- [ ] Tutorial board is displayed in the center
- [ ] Clicking the prompted cell highlights the correct step
- [ ] Completing the 2-move tutorial dismisses it and loads a real puzzle
- [ ] Clicking **Skip tutorial** (×) immediately loads a real puzzle
- [ ] After skipping or completing, the tutorial does not reappear on the same session

---

## 3. Starting a new casual game

- [ ] A 3×3 Easy puzzle loads by default after onboarding
- [ ] Board shows a mix of lit (on) and dark (off) cells — not all the same
- [ ] **3×3** and **Easy** buttons appear active/selected in the left panel
- [ ] Moves counter reads `0`
- [ ] Timer reads `00:00` and is **not yet running**

---

## 4. Timer behavior

- [ ] Timer stays at `00:00` before the first click
- [ ] Timer starts counting up on the **first cell click**
- [ ] Timer continues ticking each second during play
- [ ] Timer **stops** when the puzzle is solved (win)
- [ ] Timer **stops** and does not reset when Hint is used (hint freezes the clock)
- [ ] Clicking **Reset** resets the timer back to `00:00`
- [ ] Clicking **New Puzzle** resets the timer back to `00:00`

---

## 5. Cell toggling

- [ ] Clicking a cell toggles that cell **and** its orthogonal neighbors (up/down/left/right) — no diagonals
- [ ] Corner cell (e.g. top-left): toggles 3 cells (itself + right + below)
- [ ] Edge cell (e.g. top-center on 3×3): toggles 4 cells
- [ ] Center cell (on 3×3): toggles 5 cells
- [ ] Moves counter increments by 1 on each click
- [ ] Clicking a cell after the puzzle is solved does nothing (board is locked)

---

## 6. Reset behavior

- [ ] **Reset** restores the board to its state at the start of the current puzzle
- [ ] Moves counter resets to `0`
- [ ] Timer resets to `00:00`
- [ ] Hint highlight clears
- [ ] The same puzzle (same lit cells) is shown — not a new puzzle

---

## 7. New Puzzle behavior

- [ ] **New Puzzle** generates a different board from the current one
- [ ] Grid size and difficulty remain the same as before
- [ ] Moves reset to `0`, timer resets to `00:00`
- [ ] Personal best stats (Best Moves, Best Time) are preserved from the previous session

---

## 8. Grid size and difficulty switching

- [ ] Clicking **4×4** shows a 4×4 board (16 cells)
- [ ] Clicking **7×7** shows a 7×7 board (49 cells)
- [ ] Switching difficulty (Easy → Expert) generates a noticeably different density of lit cells
- [ ] Stats label updates to reflect the new grid/difficulty combo
- [ ] Personal bests are tracked **per grid+difficulty combination** (3×3 Easy best is separate from 5×5 Hard best)

---

## 9. Hint behavior

- [ ] Clicking **Hint** highlights one cell with a distinct color (amber border)
- [ ] The highlighted cell is the first move of the optimal solution
- [ ] Clicking **Hint** again after acting on the first hint shows the next suggested move
- [ ] Timer freezes on first hint use and does not resume
- [ ] Hint-assisted solves still trigger the win modal
- [ ] Win modal time display shows `hint used` label alongside the time

---

## 10. Solve / win flow

- [ ] Solving the puzzle (all cells off) triggers the ink-bloom animation
- [ ] Win modal appears with: **Grid size**, **Difficulty**, **Moves**, **Time**
- [ ] Values in the modal match the stats panel (same move count and time)
- [ ] **New Puzzle** button in the modal starts a fresh puzzle and dismisses the modal
- [ ] After winning, **Total Solved** increments by 1 in the stats panel
- [ ] If it is a personal best, **Best Moves** and/or **Best Time** updates

---

## 11. Win modal / stats display

- [ ] Modal overlay covers the board (ink bloom visible behind)
- [ ] Modal title reads **"Board Darkenned"**
- [ ] Lotus divider ornament renders correctly
- [ ] All four stat cells (Grid size, Difficulty, Moves, Time) are populated — no dashes or blanks
- [ ] Closing the modal via **New Puzzle** removes the ink bloom and resets the board cleanly

---

## 12. localStorage / refresh behavior

- [ ] Solve a puzzle, note Best Moves and Total Solved
- [ ] Hard-refresh the page (Ctrl+Shift+R / Cmd+Shift+R)
- [ ] Best Moves, Best Time, and Total Solved survive the refresh
- [ ] Grid size and difficulty reset to default (3×3, Easy) after refresh — that is expected
- [ ] Onboarding does **not** reappear after refresh (completion is stored)

---

## 13. Desktop layout

- [ ] Three-column layout: left panel | board | right panel, side by side
- [ ] Left and right panels are roughly equal height
- [ ] Board is centered and fully visible without scrolling at 1280×800
- [ ] Decorative art (bamboo, mist, stones) is visible and not clipped
- [ ] No horizontal scrollbar at standard desktop widths

---

## 14. Mobile layout

> Test at 390×844 (iPhone 14) or use DevTools device emulation

- [ ] Single-column layout: board on top, controls below
- [ ] Board cells are large enough to tap comfortably (no mis-taps on adjacent cells)
- [ ] All buttons (New Puzzle, Reset, Hint) are fully visible and tappable
- [ ] Stats panel is readable
- [ ] Win modal fits the screen without overflow or cut-off buttons
- [ ] Ink bloom on win uses the fast CSS animation (not the slow SVG version) — should complete in ~720ms

---

## 15. Browser console check

- [ ] Open DevTools → Console before loading the page
- [ ] Load the page — no red errors on load
- [ ] Play through a full game — no red errors during gameplay
- [ ] Trigger a win — no red errors, no failed network requests
- [ ] Open DevTools → Network — filter by `supabase` — **zero results**
- [ ] `scoreSubmission.js` does **not** appear in the Network tab at any point

---

## 16. Slow network / offline sanity check

- [ ] In DevTools → Network, throttle to **Slow 3G**
- [ ] Reload the page — game board appears and is playable before all art assets finish loading
- [ ] Gameplay (cell clicks) works while background images are still loading
- [ ] Set Network to **Offline** mid-game — timer and moves still update (no JS crash)

---

## 17. Leaderboard / Daily Challenge confirmation

- [ ] **Global Leaderboard** card is visible in the left sidebar with **Hall of Calm** branding
- [ ] Clicking the bottom **Global Leaderboard** button opens `leaderboard.html`
- [ ] Rankings page shows loading, empty, loaded, and error states without private identity fields or a retry button
- [ ] No "Daily Challenge" button, tab, or link anywhere on the page
- [ ] No broken UI element that references online ranking or score submission
- [ ] Console shows no failed Supabase requests

---

## Sign-off

| Tester | Date | Browser | Device | Result |
|--------|------|---------|--------|--------|
|        |      |         |        |        |
|        |      |         |        |        |

**Overall:** PASS / FAIL / PASS WITH NOTES

**Notes:**
