# Phase 4 · Supabase installation

**13 December 2026 · Installed, ranked play closed.** The existing project
`vyfelfwnclzswmgntzwi` runs the new backend alongside the previous Daily service.
There was no backup, reset, schedule import, Auth change, Git push or Cloudflare deployment.

## Deployment evidence

- All eight pre-install schema fingerprints matched the [Phase 3 rehearsal](phase-3-database.md).
  Supabase assigned versions from `20261213153243` through `20261213153836` to the nine new
  migrations. The [history test](../tests/launchMigrationHistory.test.mjs) checks the names
  and normalized SQL hashes of all 13 deployed migrations. Do not replay them.
- `daily-ranked` v1 is active. Both retrieved TypeScript files match the local sources after
  line-ending and surrounding whitespace normalization. Only this function has gateway JWT
  verification disabled. It validates players internally for ranked actions. The deployment
  hashes and gateway verification settings of `start-daily-attempt` v3 and
  `submit-daily-score` v5 remained unchanged.
- The existing public leaderboard still returned 10 results. Both legacy endpoints answered
  browser preflight requests with HTTP 200. No player signed in, started an attempt or
  submitted a score as part of these checks.
- Before and after installation, counts matched for 11 Auth users, 11 identities, 11 profiles,
  28 legacy attempts, 10 scores and 21 audit rows. No release state exists. The four legacy
  write guards remain inactive. V3 puzzles, attempts, scores and public results are empty.
- Signed-out status returned HTTP 200 with `challenge_unavailable`, no board and
  `Cache-Control: no-store` across Full Light 4–7 and Half Light 4–8. The public V3 leaderboard
  returned HTTP 200 and an empty array. These results are expected before schedule import.
- All 266 Node tests and the disposable PostgreSQL rehearsal passed after version alignment.

## Access review before opening

Supabase completed its security, performance and health checks. It flagged
[`daily_launch_leaderboard` as a critical owner-rights view](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view).
The [view definition](../supabase/migrations/20261213153422_create_daily_launch_catalogue.sql)
joins solved attempts to scores and puzzle metadata. Its 11 projected columns omit player IDs,
raw actions, board contents and solutions. Browser roles have read-only access to the view.
The three API roles have no direct access to private launch tables or permission to run reset,
open or import. Only the service role among them can call the ranked RPC.

Review the view with populated staging data before opening. Verify signed-out and signed-in
readers receive only public solved rows. A switch to [invoker rights](https://supabase.com/docs/guides/database/postgres/row-level-security)
would require revisiting how the public results are served. Keep private table grants restricted.

Other findings were [disabled leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection),
eight private tables with [RLS and no policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy),
two [unindexed foreign keys](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)
and six [unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index).
Keep the private tables closed. Review index usage with representative traffic.

## Next phase

Confirm the UTC start date and certify the [private schedule](production-launch-readiness.md#step-3--prepare-one-year-of-private-boards).
Keep production reset and ranked opening separate. Test Google and Twitch, concurrent starts,
score submission, public results and midnight rollover on an isolated hosted environment.
