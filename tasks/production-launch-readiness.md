# Darkenn V3 · Clean launch on the existing Supabase project

**13 December 2026 · Phase 4 installed, V3 closed.** [The current Supabase project](https://supabase.com/dashboard/project/vyfelfwnclzswmgntzwi) now hosts both services. The existing site and Auth configuration remain unchanged. The private schedule, competition reset, frontend deployment and ranked opening are still pending. Run no live reset until launch approval.

## Cloudflare deployment and recovery

The supplied Cloudflare screenshots confirm the static-assets Worker `darkenn` serves both `darkenn.com` and `www.darkenn.com`. Workers Builds is enabled for `anirbanbiswas91/Darkenn`. Production uses `main`, root `/`, no build command and `npx wrangler deploy`. Keep DNS, domains and these settings unchanged.

- [x] The supplied **Active deployment** screenshot identifies Worker version `833f1303`, shown as deployed five months earlier. The newer `f07a7fc7` row is a branch build. Record the active version again at release time, since the live version can change.
- [ ] Before cutover check **Deployments → View rollout history** for the full active version ID, timestamp and traffic split. The supplied screenshot shows 0% next to the version and 100% at the far end of the bar. Keep the allocation unconfirmed until checked.
- [x] Non-production builds use `npx wrangler versions upload` and public [version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/). The local candidate enables its live Supabase client only at the two HTTPS production origins. The preview, OAuth callback and leaderboard share this restriction. Verify in the hosted preview before release.

**No database backup for this launch.** The supplied Supabase Free plan screenshot reports no scheduled backups. The owner accepts proceeding without a backup. No upgrade or export is planned. Treat the approved deletion as permanent. A Cloudflare rollback only replaces the frontend. It cannot restore deleted database rows or undo the write fence. This decision does not authorize an immediate reset.

**Reset scope.** Keep Supabase Auth users, identities, provider settings, session keys, project URL and OAuth callbacks. The [prepared reset](../supabase/migrations/20261213153547_prepare_daily_launch_reset.sql) clears old Daily scores, attempts, audit history, intermediate ranked attempts and all game profiles in `public.players`. Returning players can use the same Google or Twitch account and must choose a nickname again. Old nicknames become available to other players. Auth deletion is outside this plan. On-device Casual progress is handled by the browser separately.

## Step 1 · Local release preparation

- [x] Confirm [GitHub main](https://github.com/anirbanbiswas91/Darkenn/commit/b9618e3318e9c1867304b339a9726c3b7d995a87) and local HEAD shared b9618e3 at review. The release lives in working files on `feature/fold-the-night-prototype`. Main alone cannot reproduce it.
- [x] Limit [Wrangler static assets](../.assetsignore) to the three HTML pages, stylesheet, icons, social preview, 38 browser modules and 15 artwork/audio files. The local check found 61 files. The [regression test](../tests/releaseAssets.test.mjs) checks the dependency list. All 264 tests passed after preview isolation.
- [x] Rehearse 365 UTC days in memory. A run starting 14 December 2026 verified 3,285 ranked entries and 3,285 separate Practice boards in 238 seconds. Zero fallbacks were needed. This temporary seed and date do not designate the production schedule.
- [ ] Review every untracked runtime file and migration before a future commit. Resolve the missing remote integration branch under the repository's release policy. Prepare one reviewed release PR after authorization. Verify a fresh checkout with `node --test` and `git diff --check`.
- [ ] Verify the actual Cloudflare upload manifest. [Wrangler](../wrangler.jsonc) uses the repository root. Workers respects [asset exclusions](https://developers.cloudflare.com/workers/static-assets/binding/). Keep private schedule files, OAuth secrets and service keys outside Git and the web root even when files are excluded from upload.
- [x] Confirm the [Cloudflare Git integration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/). Treat a merge to main as production deployment. Avoid a parallel manual deploy.

**Local safety** — [authConfig.js](../src/authConfig.js) returns no live configuration on other origins. Loopback demo data remains local. Turning demo mode off does not enable production access. Use a separate test configuration for ranked QA. The origin check avoids accidental requests. Database permissions and server-side identity checks remain essential.

## Player experience

| Mode | Full Light | Half Light |
| --- | --- | --- |
| Casual | 3×3–7×7, 300 stages | 4×4–8×8, 300 stages |
| Daily | 4×4–7×7, four independent attempts per UTC day | 4×4–8×8, five independent attempts per UTC day |

Casual has 60 stages per size, five pages of 12. A clear unlocks the next stage. Twelve clears unlock the next size. Daily grids are independent of Casual unlocks. All players in the same date, style and size get the same ranked board. Starting consumes that bracket's attempt. Practice is separate and does not score.

The new client asks `daily-ranked` for server time and challenge status. The function verifies identity for ranked actions and calls `public.process_daily_launch_request`. PostgreSQL owns attempts, replays the ordered actions, times the run and records the solve. Hall of Calm and Global Leaderboard both read `public.daily_launch_leaderboard` by UTC date, style and size. There is no extra leaderboard hosting service.

The [score calculation](../src/rankedScore.js) is `round(base × par / taps / log2(elapsedSeconds + 2))`, with bases 15,000 / 22,000 / 30,000 / 40,000 / 50,000 for sizes 4–8. Use the server's elapsed milliseconds divided by 1,000. Folds are free. The [SQL view](../supabase/migrations/20261213153422_create_daily_launch_catalogue.sql) orders by taps, elapsed milliseconds, completion timestamp and attempt ID. A player with fewer taps can rank ahead of a higher point score. If equal taps and times should share a place, change both the receipt and the view before release.

Keep First Light, Google and Twitch login, sound, hints, accessibility, phone touch controls, sharing, timers, progress saving and both win animations functional. Casual stages replace the old difficulty selector. Old competitive links may expire with guidance. Returning players choose a nickname again before their first ranked attempt. Communicate this before switching.

## Step 2 · Prepare the existing project for V3

1. **Phase 3 rehearsal passed locally.** See the [migration report](phase-3-database.md) for read-only production evidence and disposable PostgreSQL results. No production data was copied into the rehearsal.
2. **Phase 4 database installed.** All 13 [migration files](../supabase/migrations/) match the deployed SQL and versions through `20261213153836_daily_launch_attempts_per_grid.sql`. No history repair or replay is needed. The reset definition is installed and has never run in production.
3. **Phase 4 service deployed.** [daily-ranked](../supabase/functions/daily-ranked/index.ts) v1 and its [shared helper](../supabase/functions/_shared/rankedDailyRelease.ts) are live. See the [verification record](phase-4-backend.md) for access checks and the outstanding leaderboard view review.
4. **Verify ranked authentication in staging.** Preserve `verify_jwt = false` for this function only, since status and Practice accept signed-out players. Preserve in-function validation on ranked operations. Confirm the service credential stays server-side. Verify missing, expired, anonymous and unsupported sessions cannot play ranked. See [function configuration](https://supabase.com/docs/guides/functions/function-configuration).
5. **Review the leaderboard with populated fixtures.** Check both browser roles against the expected columns and solved rows. Keep all private tables and owner operations inaccessible. Rerun Supabase advisors after staging.
6. **Keep existing production settings.** Use the current project URL, browser publishable key, Google client ID and `darkenn:auth:v1` storage key. Keep credentials on the server. Check both existing sessions and signed-out flows. Ensure the client reloads profile state after the reset, including for stale tabs.
7. **Verify both providers.** Keep the current [Google](https://supabase.com/docs/guides/auth/social-login/auth-google) and [Twitch](https://supabase.com/docs/guides/auth/social-login/auth-twitch) configuration. The Supabase callback stays `https://vyfelfwnclzswmgntzwi.supabase.co/auth/v1/callback`. Confirm Google browser origins and [allowed return URLs](https://supabase.com/docs/guides/auth/redirect-urls) for the apex and www hostnames. Verify the app callback retains query parameters through Cloudflare redirects. Test both providers end to end.

## Step 3 · Prepare one year of private boards

Use different private seeds in staging and production. Keep at least 32 random bytes per seed and store the seed and bundle outside the repo and web root in restricted, backed-up storage. The bundle contains future boards and solution data. Use the final campaign catalogues when generating it.

```text
node scripts/validateLaunchStrategy.mjs --samples 10000
node scripts/authorLaunchDaily.mjs --start YYYY-MM-DD --days 365 --shadow
node scripts/authorLaunchDaily.mjs --start YYYY-MM-DD --days 365 --seed ABSOLUTE_SEED_FILE --out ABSOLUTE_BUNDLE_FILE
node scripts/authorLaunchDaily.mjs --start YYYY-MM-DD --days 365 --verify ABSOLUTE_BUNDLE_FILE
```

- [ ] Substitute the approved UTC start date. Review the [author](../scripts/authorLaunchDaily.mjs), [research evidence](../docs/Half_Light_Mathematical_Research.md) and run output. Require 3,285 ranked entries with 3,285 alternate Practice boards, proven par and the intended chase resistance. Full Light 4×4 cycles 32 boards in nine symmetry classes. Repeats across cycles are expected. Confirm Half Light Saturday 4×4 requires a double fold at par and sizes 5–8 meet pars of 5, 5, 6 and 7 respectively.
- [ ] Import the verified JSON via owner-only `private.import_daily_launch_schedule(jsonb)` using a protected parameterized connection. Keep the payload out of logs and query history. On staging, repeat the import and verify existing commitments remain unchanged. Verify a differing replacement is rejected. Check the planned date and the next UTC day separately. Importing a schedule alone leaves the new service unavailable until a release state exists.
- [ ] Run the following read-only checks after staging import. Replace the date with the actual schedule start. Require zero missing brackets and 365 dates for each of the nine style/size pairs.

```sql
select * from private.daily_launch_coverage(date 'YYYY-MM-DD', 365);

select ruleset, grid_size, count(distinct puzzle_date) as days
from private.daily_launch_puzzles
where puzzle_date >= date 'YYYY-MM-DD'
  and puzzle_date < date 'YYYY-MM-DD' + 365
group by ruleset, grid_size
order by ruleset, grid_size;
```

## Step 4 · Verify on a disposable environment

Use an isolated backend with its own seed and test accounts for scored tests. A private URL alone does not isolate scores. Follow the [manual guide](../docs/Manual_Verification_Guide.md#ranked-daily-challenge). Use `?preview=off` on loopback with test configuration to disable fabricated standings and unlocked campaigns. Confirm the hosted preview never shows demo data.

| Area | Required evidence before release |
| --- | --- |
| Returning players | Open the new site with old browser storage. Verify an existing session, a fresh sign-in, nickname setup, normal campaign locks, sound, tutorial, keyboard navigation, sharing, reload and persistence of new saves. Test Google and Twitch, duplicate names, popup cancellation and sign-out. |
| Casual | Check both styles, stage paging, 12th clear, size unlock, final stage, hints, reset, personal bests and timer. Confirm play works signed out and when Supabase cannot respond. |
| Half Light | Test all four fold buttons and swipes, both fold orders, opposite directions, odd centers, double folds and session resume. Only taps count. Win only when flat and dark. Check action replay for mirrored sides. |
| Daily | Check all nine grids, especially Full Light 6×6 and Half Light 8×8. Check status stays covered, no pre-start board or par in status, same puzzle across accounts, no ranked hints or reset, Practice cannot score. Verify unsupported grids stay unavailable. |
| Concurrency and time | Two starts of one bracket return one attempt. Different sizes stay independent. Test forfeit, duplicate requests, lost responses, reconnect and stale tabs. Time keeps running. Test real UTC rollover and a skewed device clock, future and past links and yesterday's replay. |
| Standings | Submit staging results in each bracket. Compare server receipt, Hall of Calm, Global Leaderboard, score, rank and share links. Verify empty, slow, offline and error states. Verify style, size, date and Back to Game survive redirects. No demo rows on the hosted origin. |
| Mobile and desktop | Check physical iOS Safari and Android Chrome where available, 320/390 px layouts, landscape, desktop Chrome, Edge, Firefox and Safari. Check animation interruptions, reduced motion, focus order, hover labels, phone touch targets and the final win transition. |
| Reliability | Record error rates and p50/p95 timings for status, start, action batches, final receipt and standings against the current baseline. Exercise expected peak concurrency on staging. Check database capacity, function usage, egress, billing limits and alert delivery. Set owner-approved limits before launch. |

**Stop** for a wrong backend, leaked private puzzle, broken provider, stale assets, missing bracket, wrong grid, duplicate or mismatched score, or a failed rollback rehearsal.

## Step 5 · Switch the site at an agreed UTC midnight

- **Before cutover** — Record the approved release SHA, previous Cloudflare deployment, migration review, schedule checksum and recovery procedure. Import the verified schedule into the same production project only after the additive schema changes are approved. Confirm coverage and all nine launch-day grids. Announce the clean standings and nickname reset. Stop legacy starts and let old runs finish before the UTC cutoff.
- **At 00:00 UTC / 05:30 India time** — After explicit approval of the deletion scope, the database owner runs `private.reset_daily_launch` once for the server UTC date. This creates the closed launch state and blocks legacy writes. Verify Auth identity mappings are unchanged, application profiles are empty, no legacy scores remain and the new standings are empty. Verify all nine statuses and Practice.
- **Promote** the reviewed frontend through the verified Cloudflare path. Test existing sessions, both sign-ins, nickname setup, Casual, Daily, callback, Hall of Calm and leaderboard. When checks pass, the owner can enable ranked with `private.set_daily_launch_open(true)`.
- **Observe** the first legitimate results in both styles, the first hour and the next UTC rollover. Retire obsolete endpoints and database objects only after the recovery window and dependency review.

### Recovery rules

Before reset, hold the release and keep the previous service active. After reset, database triggers block old writes even if the old frontend is restored. Keep a V3-compatible release available for Casual and Practice. If necessary, pause ranked with `private.set_daily_launch_open(false)`. This blocks start, resume, append and forfeit while the clock continues. Preserve new writes and repair the V3 service. Never rerun the reset to recover a deployment.

### Operations after launch

Assign someone to receive alerts and someone to cover absences. Set up a daily owner-authorized check that sends an alert for **any row** returned below or a failed check. Test it in staging with a missing future bracket. The SQL function alone does not schedule notifications.

```sql
select * from private.daily_launch_coverage(
  (now() at time zone 'UTC')::date, 14
);
```

Also alert on missing current boards, repeated sign-in errors, ranked service failures, score discrepancies and unusual latency. Keep logs free of tokens, schedules and raw user details. Extend coverage well before the 14-day threshold using the original seed and start date, the previous verified bundle as `--history`, a new output file and the new total number of days. Verify and import again. The SQL check caps each call at 365 days, so inspect longer ranges in additional windows.

**Launch sign-off record** — Save the release SHA, deployment ID, migration comparison, no-backup decision, schedule checksum and coverage, provider and mobile test results, approval of the data changes, monitoring owner and UTC opening time in a private release record. Keep credentials and individual player data out of this public repository.
