# Known Issues and Follow-ups

_Last reviewed: 2026-06-10 on `sprint/daily-04-google-auth`._

Status:

```text
OPEN | PLANNED | RESOLVED | WONTFIX | INFO
```

## High

### KI-1 - Daily first-reveal protection across refresh - RESOLVED

Sprint R1 replaces the in-memory committed-key Set with a schema-v2 Daily record keyed by date,
grid, difficulty, and generator version.

Reveal consumption is persisted before board visibility. Refreshes and later attempts remain
practice-only, while corrupt or unavailable storage fails closed instead of granting eligibility.

**Remaining boundary:** this is local client protection. Sprint R6 will make the server authoritative
per authenticated player.

### KI-2 - Obsolete leaderboard scaffolding - PLANNED

`src/supabase.js` and `src/scoreSubmission.js` target the superseded design:

- generic `scores`
- `time_secs`
- client-computed score
- no Daily puzzle identity
- no official attempt
- no move replay validation

**Risk:** an agent may connect the wrong architecture.

**Action:** do not wire or extend these files. Remove or permanently quarantine them after the new
Google OAuth and Daily API modules are verified.

### KI-3 - No authoritative Daily backend exists - PLANNED

The Daily client now has an isolated Google OAuth/session boundary, but it has no server-side attempt
commitment, RLS-protected `daily_scores`, or validation Edge Function. The committed publishable-key
placeholder must also be replaced and provider redirects configured before live OAuth testing.

**Risk:** current local eligibility and completion data are not suitable for a public leaderboard.

**Action:** complete live R4 provider configuration, then release sprints R5 through R8.

### KI-13 - OAuth production configuration is external - PLANNED

`src/authConfig.js` intentionally fails closed while its publishable key is a placeholder. Google
Cloud and Supabase redirect allowlists also live outside Git.

**Action:** follow `docs/Google_OAuth_Setup.md`, verify local and production OAuth, and never commit
provider secrets or a service-role key.

## Medium

### KI-4 - Daily generator contract is fixture-locked - RESOLVED

Eight committed fixtures protect the exact `daily-v1` board, ordered source moves, and diagnostic
hash across the browser and future server implementation.

The canonical identity, legacy-compatible seed input, JavaScript 32-bit arithmetic, retry behavior,
and server acceptance gate are documented in `Daily_Generator_Server_Port_Contract.md`.

**Rule:** any behavioral change requires a new generator version. Never rewrite existing fixture
values to make a changed `daily-v1` implementation pass.

### KI-5 - Client timing is precise but not proof - INFO

The timer uses `performance.now()`, starts at Daily reveal, and is sampled before solve or forfeit
transitions. Its tests prove duplicate-start protection, frozen stops, and reset behavior.

A server still cannot prove elapsed time from a final client payload alone.

**Action:** keep moves as the primary rank key, compare `time_ms` against server attempt timestamps,
and reject impossible values.

### KI-6 - Manual cache tokens are error-prone - MITIGATED

Every CSS or JavaScript change requires a matching `?v=` update. Missing a token can ship stale assets.

**Mitigation:** `tests/releaseCacheParity.test.mjs` enforces that HTML entrypoints and every published browser module share the same active `?v=` cache-bust token and validates `_headers` cache policy. Keep bumping tokens across every caller whenever changing browser assets.

### KI-7 - No general automated test suite - INFO

Sprint R1 adds focused built-in `node:test` coverage for Daily persistence without adding production
dependencies or a general test runner.

**Action:** continue focused pure-module tests in R2 and R3. Do not introduce a bundler or general npm
build pipeline.

### KI-8 - UTC rollover behavior needs explicit testing - PLANNED

Daily identity uses a UTC date. The app must not silently replace a puzzle during an active attempt.

**Action:** include open-tab UTC rollover in hardening.

## Low

### KI-9 - Placeholder leaderboard was intentionally not real - RESOLVED ON RELEASE BRANCH

Sprint 9 replaces the placeholder panel with a public, clickable Global Leaderboard dialog.

**Action:** keep signed-out public-read and privacy checks in hardening.

### KI-10 - `confetti.js` appears unused - RESOLVED

The win flow uses `inkTransition.js`. Unused `src/confetti.js`, dormant `src/storage.js`, and orphaned
`assets/theme-zen/art/stats-heading-icon.png` were removed during the Product Polish Sprint cleanup (`POL-071`).

### KI-11 - `setStatusText` is a no-op - OPEN

Some status calls do not produce visible feedback.

**Action:** route necessary messages through the existing toast system or remove dead calls during a
targeted UI cleanup.

### KI-12 - Region choice should be confirmed before real data - INFO

The likely audience may benefit from an India-proximate Supabase region. Region changes become harder
after production data exists.

**Action:** confirm the production Supabase region before schema deployment.

## Release limitation statement

Google OAuth and server replay validation improve fairness but do not make cheating impossible.
Players can use multiple Google accounts or external solvers. Product copy should say
`server-verified` rather than `cheat-proof` or `human-only`.
