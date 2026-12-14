# Darkenn V3 implementation checklist

The [phased plan](plan.md) covers implementation and local verification. Live release work is listed separately below.

| Task | Depends on | Acceptance and verification |
| --- | --- | --- |
| V3-01 Audit active routes and storage | — | Trace both standard score stores and the deployed schema. Record standard deletion predicates, shared dependencies, and the Casual, account and Half Light baselines. |
| V3-02a Implement independent par oracle and pure chase | V3-01 | Exact par and replay pass on exhaustive 3×3/4×4 and sampled larger boards. Every residual correction is cheapest by physical count with deterministic ties. |
| V3-02b Verify direction and gate contracts | V3-02a | Check all five PRD fixtures, cost and residuals by direction, replay with repeated presses, symmetry, integer threshold boundaries, invalid and unsolvable boards. |
| V3-03a Freeze the 4×4 catalogue | V3-02b | Check 32 boards, nine symmetry classes, one Expert, no within-cycle exact repeats, and no avoidable adjacent equivalents. Record the repeat policy for launch approval. |
| V3-03b Prepare larger grids and fail-closed fallback | V3-02b | Benchmark production sampling and validate at least 10,000 independent candidates per larger grid. Every normal and fallback record passes. Exhaustion and corruption leave the bracket closed. |
| V3-04a Commit official puzzle and start once per bracket | V3-01, V3-03a/b | Check eligibility, stale requests and the pre-start payload in embedded PostgreSQL. |
| V3-04b Resume, forfeit, finish and score | V3-04a | Check ownership, replay, millisecond timing, exact scoring, idempotent writes and access controls locally. |
| V3-05a Ship grid-only lobby and practice | V3-04a | Standard 4×4–7×7 entry supports server UTC, auth return, unavailable states, no hints in ranked play and separate Practice. Existing Casual and Half Light selector flows pass. |
| V3-05b Wire results, sharing, and standard-only expiry | V3-04b, V3-05a | Verified result fields match the server. V3 date/grid links round-trip, old standard links expire, and legacy standard local entries cannot affect V3 eligibility. |
| V3-06a Publish V3 standings and remove legacy consumers | V3-04b, V3-05b | Hall of Calm and full standings use the selected bracket. Moves-first ties are deterministic. Archive routes, old standard APIs and standard-only generator consumers are retired. Half Light standings tests still pass. |
| V3-06b Check the scoped reset locally | V3-06a | Verify old scores and profiles are removed in the embedded database while Auth and new results survive reset replay. |
| V3-07a Certify the local implementation | V3-03a/b, V3-05b, V3-06a | Verify 365 consecutive UTC dates across all nine brackets, supported strategy samples, repository tests and the local browser flows. |

## Future production rollout

1. [Local rehearsal](phase-3-database.md) and [Phase 4 installation](phase-4-backend.md) passed. Review the owner-rights leaderboard finding before release. Confirm the active Cloudflare deployment before changing the site.
2. Choose the UTC start date and certify the private schedule. Verify provider sign-ins, schedule coverage, scoring, grid isolation, performance and UTC rollover in the hosted environment.
3. At the approved UTC cutover, clear old competition data and game profiles, verify Auth identities survived and open ranked with empty standings.

See the [fresh deployment plan](production-launch-readiness.md) and [manual checks](../docs/Manual_Verification_Guide.md#staging-the-launch).
