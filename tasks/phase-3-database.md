# Phase 3 · Supabase migration rehearsal

**13 December 2026 · Historical rehearsal.** Production was read-only during Phase 3. The project was healthy on PostgreSQL 17.6 in Ireland. See [Phase 4](phase-4-backend.md) for the subsequent deployment.

## Verified baseline

Production recorded four migrations. Each local script matched the SHA-256 of its stored SQL after normalizing line endings and removing surrounding newlines. Only the local filenames changed. The [history test](../tests/launchMigrationHistory.test.mjs) protects those versions and SQL bodies.

| Supabase version | Local migration name |
| --- | --- |
| 20260611144926 | create_players_profile |
| 20260611173303 | create_daily_competition_schema |
| 20260612042109 | add_daily_score_validation_helpers |
| 20260612223108 | add_daily_v2_calibrated_generator |

The [read-only query](../supabase/tests/prelaunch_schema.sql) returned the same [fingerprints](../supabase/tests/prelaunch_schema.json) as the locally reconstructed baseline. The comparison covered five game relations, 58 columns, 33 constraints, 14 indexes, six RLS policies, 34 table privileges, 22 column privileges and the audit helper. No custom triggers on those relations were found. No extra tables referenced the reset targets. This is a scoped comparison of game objects, not a database backup.

The June hardening changes were present without a separate ledger entry. They include the leaderboard's invoker and barrier flags, safe column grants, profile policies and the composite foreign-key index. Reapplying this SQL on the already-hardened local database preserved all eight fingerprints and existing fixtures. Phase 4 recorded the reconciliation without rewriting existing history.

## Rehearsed deployment order

The versions below reflect the timestamps Supabase assigned during Phase 4. All nine are installed.

| Installed version | Purpose |
| --- | --- |
| 20261213153243 | Reconcile the existing leaderboard and profile hardening |
| 20261213153305 | Install intermediate ranked tables and shared helpers |
| 20261213153318 | Add the intermediate score projection |
| 20261213153408 | Add shared grid support |
| 20261213153422 | Install private V3 catalogue, attempts, scores, state and public standings |
| 20261213153441 | Install the launch RPC and score function |
| 20261213153547 | Define owner-only reset and pause controls and conditional legacy write guards |
| 20261213153601 | Define owner-only schedule import and coverage checks |
| 20261213153836 | Give every account a separate attempt per date, style and size |

The unpublished intermediate RPC and two intermediate standings views are restricted to the owner. The existing live Daily view and functions remain available during preparation. The V3 leaderboard is read-only for browser roles. Only the service role can invoke the launch RPC through the API. Browser and service roles have no direct launch table access or execution rights on reset, open or schedule import.

## Rehearsal evidence

Run from the repository root with a temporary PGlite 0.3.15 installation outside the repo. The embedded runner uses synthetic users and generated fixtures. It needs no production credentials.

```text
node --test
node scripts/verifyLaunchPostgres.mjs PATH_TO_PGLITE_DIST --show-baseline
```

- All 266 Node tests passed. The [SQL fixture suite](../supabase/tests/ranked_daily.sql) also passed on an empty embedded database after all 13 migrations.
- The [integration rehearsal](../scripts/verifyLaunchPostgres.mjs) reproduced the project's default grants. It checked anonymous, authenticated and service-role permissions. Legacy rows survived migration installation. A reset with eight grids or a wrong UTC date failed without changing the fixture counts.
- The full migration chain and reset ran inside a disposable transaction. All nine status and Practice responses matched their brackets. Rolling back the test transaction restored the legacy fixtures. **This cannot reverse a committed production reset.**
- An independent committed rehearsal retained test Auth users and identities, cleared old nicknames and competition rows, blocked stale writes and required a new nickname. Retrying the reset preserved new standings and profiles.
- The runner tested both styles, independent grids, folded resume, pause and reopen, duplicate actions, score calculation and ordering. Simulated Google and Twitch identities received distinct attempts on the same puzzle. Real OAuth, concurrent network calls, server latency and live midnight rollover remain hosted checks.

## Production handoff

1. Phase 4 confirmed target `vyfelfwnclzswmgntzwi`, migration order and schema. Refresh counts at cutover.
2. Keep the reset, schedule import and opening separate. Do not replay installed migrations.
3. Continue the [launch plan](production-launch-readiness.md). Before the later reset, verify the private schedule, notify players and obtain cutover approval. The owner accepts proceeding without a backup. The reset permanently clears game profiles, historical scores, attempts and audit rows. Preserve Auth. A frontend rollback cannot restore deleted data.
