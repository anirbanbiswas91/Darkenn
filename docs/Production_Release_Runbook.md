# Darkenn Daily and Global Leaderboard Production Runbook

> Historical release only. For V3 use the [current launch plan](../tasks/production-launch-readiness.md).
> Do not use the older production-linked QA workflow below for V3.

This runbook belongs to the unreleased Daily + Global Leaderboard release branch. It is a final safety
check before the combined production merge. Darkenn still has no build command; verification uses
static checks, Node's built-in test runner, Supabase dashboard checks, and browser smoke tests.

## Release posture

- Daily Challenge and Global Leaderboard must ship together in one final production merge.
- Sprint 12 is verified from a temporary, unadvertised Cloudflare Pages QA deployment before the
  owner merges the final PR to `main`.
- The QA deployment uses the production Supabase project for end-to-end Google/Twitch, attempt,
  submission, and leaderboard verification. Test scores may enter production tables and must be
  cleaned deliberately if needed.
- Casual play, First Light, local stats, sound, and the ritual menu must remain stable signed out.
- Official Daily requires a signed-in Google or Twitch identity, a saved leaderboard name, and a
  server-issued official attempt.
- Practice replays are allowed locally but must never improve the Global Leaderboard.
- Email-only, anonymous, unsupported-provider, missing-profile, and signed-out sessions are rejected
  for official Daily attempts and score submission.

## Required production secrets and providers

- Supabase Auth providers: Google and Twitch enabled.
- Supabase Email provider: disabled for the MVP, or rejected by the Edge Functions before official
  Daily reveal.
- Edge Functions must have access to:
  - `SUPABASE_URL`
  - `SUPABASE_SECRET_KEYS` through Supabase's current default secret dictionary, or the legacy
    `SUPABASE_SERVICE_ROLE_KEY` fallback if the project still uses it.
- Service-role or secret keys must never be committed to the repository or copied into browser code.
- Google and Twitch client secrets live only in their provider consoles/Supabase dashboard.

## Pre-release checks

Run from the release worktree:

```powershell
node --check src/main.js
node --check src/ui.js
node --check src/share.js
node --check src/authConfig.js
node --check src/authSession.js
node --check src/authIntent.js
node --test tests/*.test.mjs
git diff --check
```

Run manual browser verification on the approved production origin and local preview:

- Temporary Cloudflare Pages QA origin: use the unadvertised Sprint 12 Pages project URL configured
  in `src/authConfig.js` and provider allowlists. Do not publish this URL in public docs or UI.
- Local preview: `http://127.0.0.1:8000`

- First Light first visit and First Light Tutorial replay.
- Casual puzzle generation, click toggles, hints, reset, timer, sound, local stats, and win modal.
- Daily idle, start pending, running, solved, forfeited, and practice states.
- Google success, cancellation/error recovery, expired session, sign-out.
- Twitch success, cancellation/error recovery, expired session, sign-out.
- Public Global Leaderboard browsing signed out and signed in.
- Share flow for Casual and Daily without spoilers.
- Keyboard focus, Escape closing, reduced motion, desktop, and 390px mobile.
- No browser console errors.

## Supabase security checklist

Confirm in the Supabase dashboard or SQL editor:

- `supabase/migrations/20261213153243_harden_daily_release_schema.sql` has been applied before
  releasing the Daily client.
- RLS is enabled on `public.players`, `public.daily_attempts`, `public.daily_scores`, and
  `private.daily_score_audit`.
- `anon` and `authenticated` have no direct write grants on `daily_attempts` or `daily_scores`.
- `public.daily_leaderboard` uses `security_invoker = true`, with browser roles receiving only
  leaderboard-safe column-level SELECT on `daily_scores`.
- `private.daily_score_audit` is not exposed to browser roles.
- `public.daily_leaderboard` exposes only: mode, puzzle date, grid size, difficulty, generator
  version, nickname, moves, time, score, created timestamp, and rank.
- Direct browser writes to `daily_attempts` and `daily_scores` fail.
- `players.nickname` remains case-insensitively unique and matches `^[A-Za-z0-9]{4,15}$`.
- Supabase security and performance advisors have no critical findings for this release.

## Concurrency checks

Use two signed-in tabs for the same account and bracket:

- Starting Daily simultaneously creates at most one official attempt.
- The later reveal becomes practice-only and has no submission-capable attempt id.
- Refresh before server commitment keeps the board hidden.
- Refresh after server commitment preserves the official/practice status.
- Refresh after solve keeps local completion visible without creating a second official result.
- Repeating the exact same score submission returns the accepted score idempotently.
- Changing the submission for the same attempt is rejected.
- Signing out and signing in as another user cannot submit the previous account's solved attempt.
- UTC date rollover never silently changes an active running Daily board.

## Provider outage behavior

If Google or Twitch is unavailable:

- Casual mode remains playable.
- Public leaderboard reads remain available.
- Daily start remains blocked behind sign-in/profile requirements.
- UI should show calm auth failure or retry copy.
- Do not bypass official Daily identity checks to keep the leaderboard active.

## Rollback runbook

Client rollback:

1. Revert the release commit on `main` or redeploy the last known-good static version.
2. Leave Supabase tables and accepted scores intact.
3. Verify Casual play, local stats, and First Light still work.

Function rollback:

1. Redeploy the previous `start-daily-attempt` and/or `submit-daily-score` function source.
2. Confirm functions still use server-only Supabase secrets.
3. Re-run one official attempt and one idempotent retry test.

Database rollback:

- Avoid destructive rollback after real players have submitted scores.
- If a schema rollback is unavoidable, export/backup `players`, `daily_attempts`, `daily_scores`,
  and `private.daily_score_audit` first.
- Drop `public.daily_leaderboard` before dropping tables that it reads.
- Keep `players` unless identity/profile data is intentionally being removed.

## Anti-cheat limitations

This MVP validates identity, one official reveal, one accepted score per bracket, move replay,
minimum moves, time sanity, and server-owned scoring. It does not prove that a human solved the
puzzle unaided off-device, and it does not stop screen recording, manual sharing, or external solver
use. Treat rankings as fair enough for a small public MVP, not as tournament-grade anti-cheat.

## Post-QA cleanup

- Before or immediately after the production merge, remove the temporary QA origin from Google and
  Supabase allowlists if the Pages project is not retained for future QA.
- Remove the temporary QA origin from `src/authConfig.js` before a production cleanup release if the
  QA project is deleted.
- Delete or disable the temporary Cloudflare Pages project when it is no longer needed.
