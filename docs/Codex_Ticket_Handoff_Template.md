# Codex Ticket Handoff Template

> Copy the block below, fill the `«placeholders»`, and paste it to the agent when handing off **one
> ticket**. It's the bridge between [Tickets.md](Tickets.md) (what) and
> [Codex_Prompt_Playbook.md](Codex_Prompt_Playbook.md) (how to ask). A complete handoff means the agent
> never has to guess — which is where Darkenn changes go wrong (missed cache-bust, scope creep, broken
> Casual mode).

## The template

```md
## Ticket handoff: «TICKET-ID — Title»

### Read first
- AGENTS.md (rules — non-negotiable)
- docs/Repo_Current_State.md (what exists today)
- The ticket «TICKET-ID» in docs/Tickets.md
«- plus: any other doc the ticket references»

### Goal
«One sentence: the player- or agent-visible outcome.»

### In scope
- «bullet»
- «bullet»

### Out of scope (do NOT touch)
- «bullet — the things that would balloon this PR»
- Casual-mode behaviour must stay identical.

### Files you'll likely touch
- «path — why»
- «path — why»

### Constraints (always)
- No build step, no dependencies, no framework. Vanilla ES modules only.
- Bump the ?v= cache-bust token(s) in the SAME change for every CSS/JS file you edit
  (styles.css, src/main.js, and any module imported with ?v=). See AGENTS.md rule 2.
- Pure logic modules (board/solver/puzzleGenerator/state/storage/timer) stay DOM-free.
- Every animation needs a prefers-reduced-motion fallback.
- Don't rename a localStorage key without a migration note.
- No secrets in client code; never service_role. Don't assume `gh` CLI exists.

### Acceptance criteria
- [ ] «from the ticket»
- [ ] «from the ticket»
- [ ] Console is clean during the flow.
- [ ] Casual mode verified unchanged (Manual_Verification_Guide.md Part 1).

### How to verify
Follow docs/Manual_Verification_Guide.md §«SECTION». Run locally with:
`cd darkenn && python -m http.server 8000 --bind 127.0.0.1`

### Deliverables
1. A short plan (files + approach) BEFORE coding — wait for my OK if the change is large.
2. The diff.
3. The manual verification steps you actually ran.
4. Branch name (`feature/…` or `fix/…`) + commit message. Do not push to main; I open the PR.

### Definition of done
Ticket acceptance met, cache-bust bumped, Casual unchanged, console clean, docs updated per
docs/Design_Update_Companion.md, PR opened from a feature branch.
```

## Filled example (for reference)

```md
## Ticket handoff: B2 — Daily pre-start gate (hide board + Start Challenge)

### Read first
- AGENTS.md
- docs/Repo_Current_State.md
- Ticket B2 in docs/Tickets.md
- docs/MVP_Technical_Design.md §D1 (Daily run lifecycle)

### Goal
In Daily mode, hide the puzzle behind a "Start Challenge" gate; reveal only on Start; disable hints.

### In scope
- Pre-start overlay + Start Challenge CTA shown only when gameMode === 'daily'.
- On Start: reveal board, mark challengeStarted.
- Disable the Hint action while in Daily.
- Daily overlay styling/copy.

### Out of scope (do NOT touch)
- Millisecond timer, seeded generation, move sequence, payload (later tickets).
- Casual mode — must be byte-for-byte unchanged.

### Files you'll likely touch
- src/main.js — gate logic + Start handler + hint guard
- index.html — overlay markup + Start button + cache-bust tokens
- styles.css — overlay theme (+ cache-bust)

### Constraints
(standard block above)

### Acceptance criteria
- [ ] Daily board hidden before Start; revealed only after Start Challenge.
- [ ] Hint disabled in Daily; still enabled in Casual.
- [ ] Switching to Casual restores normal immediate-play behaviour.
- [ ] Console clean; reduced-motion overlay readable.

### How to verify
docs/Manual_Verification_Guide.md §Daily-B2.

### Deliverables / Definition of done
(standard blocks above)
```

## Tips

- If you can't fill **Out of scope**, the ticket is too vague — split it first.
- If **Files** lists more than ~4 modules, it's probably two tickets.
- Paste the **filled** handoff, not a link — agents act on what's in the prompt.
