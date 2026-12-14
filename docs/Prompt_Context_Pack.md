# Prompt Context Pack

> Portable Darkenn context for an agent without repository access. The detailed source of truth is
> Repo_Current_State.md.

## Copy from here

You are helping build **Darkenn**, a calm Lights Out-style puzzle game. A tile press flips itself and
its four orthogonal neighbours. Turn every light off to win.

**Stack:** static vanilla HTML, CSS, and native ES modules. No framework, bundler, runtime npm
dependencies, or build command. Run locally from the repository root:

```bash
python -m http.server 8000 --bind 127.0.0.1
```

**Liquid Light on the feature branch** uses the [450 ms Luminous Wave](Repo_Current_State.md#liquid-light-in-the-game)
for both styles in Casual, ranked Daily and Practice. `liquidField.js` computes the moving light and
`liquidLight.js` draws it over the board. First Light keeps its own animation. Playback controls
remain in the [local preview](Repo_Current_State.md#liquid-light-preview).

**Release model:** production `main` contains the shipped Casual game.
`feature/daily-leaderboard-release-v2` is an unreleased integration branch. Daily Challenge and the
Global Leaderboard must reach production together through one final PR from that branch to `main`.
Intermediate sprint PRs target the release branch, not `main`.

**Shipped Casual behavior:** grids 3x3 through 7x7, four difficulties, guaranteed-solvable random
puzzles, GF(2) hints/minimum moves, first-click timer, local personal bests, First Light onboarding,
ritual/About menu, sound, ink win transition, sharing, mobile and accessibility support.

**Half Light feature branch:** a third homepage mode at `/?mode=fold` reuses the Darkenn board
and controls for a 120-puzzle 4×4–8×8 chapter with sequential unlocks, simultaneous folding across
all stages, Fold hints, replay, and local best moves. `foldGame.js` owns the chapter and session,
`foldHints.js` chooses the next action, and
`foldInput.js` maps swipes. For branch status and the persistence key, see
[current Half Light state](Repo_Current_State.md#half-light-feature-branch). For preview QA, see the
[Half Light playtest](Manual_Verification_Guide.md#half-light).

**Ranked Daily feature branch:** Full Light offers 4×4 through 7×7 and Half Light offers 4×4 through
8×8. Both give each account one ranked attempt per style, grid, and UTC date. The private schedule and
per-grid standings are documented in [current ranked Daily state](Repo_Current_State.md#ranked-daily-challenge).

**Legacy Daily client baseline:**

- Casual/Daily segmented mode control.
- Daily begins at 4x4 Medium; 3x3 and 4x4 Easy are excluded.
- Board hidden until Start Challenge.
- Daily idle/running/solved/forfeited lifecycle.
- Forfeit confirmation and setup locks.
- Hints blocked in Daily.
- Deterministic `daily-v1` generator:

  ```text
  darkenn-daily-v1:${puzzleKey}:${gridSize}:${difficulty}
  ```

- Frozen canonical identity: `daily|YYYY-MM-DD|grid|difficulty|daily-v1`.
- Eight authoritative Daily fixtures cover 4x4 through 7x7 brackets.
- Diagnostic board hashes use `djb2-<eight lowercase hexadecimal digits>`.
- The exact Edge Function port contract is in `docs/Daily_Generator_Server_Port_Contract.md`.
- `performance.now()` millisecond timer starting on reveal.
- Exact Daily move-sequence capture.
- Validated move indexes with `moves === moveSequence.length`.
- Solve and forfeit sample elapsed milliseconds before UI transitions.
- Canonical snake_case transport DTO excludes client authority fields.
- A server-issued attempt ID is required before any submission candidate exists.
- Local completion payload and schema-v2 Daily persistence.
- Reveal consumption is written before board visibility.
- Refreshes and later attempts are practice-only.
- Corrupt or unavailable storage fails closed into practice.
- Google OAuth/session boundary through a pinned Supabase JavaScript v2 browser client.
- Signed-out Daily remains concealed and shows Continue with Google.
- OAuth preserves only bracket intent and never reveals or commits a Daily attempt.
- Ritual-menu account state never exposes the Google email.

**Next release task:** add the Supabase schema and RLS without changing player-facing behavior.

**No Daily backend is active:** Google Auth client handling exists, but there is no official attempt
service, score submission, real leaderboard fetch, Supabase schema, RLS, or Edge Function yet.
`src/authConfig.js` remains fail-closed until the public publishable key and provider redirects are
configured.

**Obsolete files:** `src/supabase.js` and `src/scoreSubmission.js` reflect the old generic
`scores`/`time_secs`/client-score design. Do not wire or extend them.

**Final identity and ranking direction:**

```text
mode + puzzle_key + grid_size + difficulty + generator_version
```

Google sign-in will be required before an official Daily board is revealed. Casual and public
leaderboard viewing remain available while signed out. The server will reconstruct the puzzle,
replay the move sequence, calculate minimum moves and score, and rank by:

```text
moves ASC, time_ms ASC, created_at ASC
```

**Hard engineering rules:**

1. Never push or merge an intermediate sprint directly to `main`.
2. Never commit service-role credentials or OAuth secrets.
3. Do not add a framework or general build pipeline.
4. Bump cache tokens whenever CSS or JavaScript changes.
5. Keep board, solver, generator, storage, timer, and state logic DOM-free.
6. Preserve Casual behavior.
7. Respect reduced motion and accessibility.
8. Do not invent `npm run build`; it does not exist.
9. Use `node --check`, `git diff --check`, browser QA, and future zero-dependency `node --test` files.
10. Read Repo_Current_State.md and Tickets.md before implementation.

## Copy to here

Refresh this pack whenever a sprint changes what is wired, adds a module, changes persistence, or
changes the release branch status.
