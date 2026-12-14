# Half Light ranked puzzle validation

The launch evaluates Half Light independently of [Full Light V3](../tasks/plan.md). It uses the existing fold geometry and counts physical taps. Folding and unfolding remain free. The winning board is all dark and flat.

## Exact par

A legal tap on an orientation flips a binary set of physical bulbs. Since every legal orientation is reachable at zero tap cost, put the tap effects from all four orientations into the columns of a matrix (A). The minimum tap count for board (b) is the minimum Hamming weight of an (x) satisfying (Ax=b) over GF(2). Two uses of the same effect cancel, so an optimum never needs both. Each chosen tap can be replayed by reaching its orientation, and a final free unfold satisfies the winning condition.

| Grid | Rank with folds | Reachable states, including dark | Ranked par |
| --- | ---: | ---: | --- |
| 4×4 | 14 | 16,384 | 3–5 by weekday |
| 5×5 | 25 | 33,554,432 | 5 |
| 6×6 | 36 | 68,719,476,736 | 5 |
| 7×7 | 49 | 562,949,953,421,312 | 6 |
| 8×8 | 64 | 18,446,744,073,709,551,616 | 7 |

Exhaustive 4×4 search yields 16,383 reachable nonzero boards. The counts for exact pars 1–6 are 36, 542, 4,018, 9,857, 1,922, and 8. Only 4×4 has an exhaustive maximum-par result. On the larger ranked grids, the author supplies a replayable witness at the target. To disprove any shorter route it checks all XORs formed by two subsets whose combined size could beat the witness. The independent validator constructs the tap effects from physical bulb coordinates and checks the bounds separately. One solver checks every published candidate during authoring.

## Physical chase baseline

For each legal layout, all bulbs in a stack receive the same flip. A mixed stack therefore makes that fixed layout inapplicable. In a uniform layout, the visible stacks are ordinary rectangular Lights Out cells. Simulate the first chase from each of four directions. If it leaves a residual, pick the lightest valid second pass from the shape-specific lookup and count every physical tap, including repeats. The best successful sequence supplies `C`. When all directions in all applicable layouts fail, the result is recorded separately and has no numerical `C`.

For 4×4, 4,275 reachable nonzero boards admit a fixed-layout single-pass clear and 4,479 admit a single- or two-pass clear. The exact weekday filters admit 10,630 boards across the usual par buckets before the public-board and symmetry reservations, plus 754 Saturday candidates that require the double fold at par. The larger grids require a flat-only solution, where one exists, to take at least two more taps than exact mixed-layout par. A successful physical baseline must take at least 2.5 times par. These results describe fixed-layout procedures. Players can plan ahead or switch layouts to find better routes.

Run the reproducible independent comparisons with `node scripts/validateLaunchStrategy.mjs --samples 10000`. The seed defaults to `20261208`. Larger-grid samples use two source-route distributions and exclude duplicate symmetry classes. Sample counts and solver timings characterize those distributions and the local verification runtime.

| Grid | Qualified mixed-layout witnesses | Qualified uniform witnesses | Qualified with all fixed-layout baselines failing |
| --- | ---: | ---: | ---: |
| 5×5 | 2,430 / 5,000 | 2,342 / 5,000 | 3,182 |
| 6×6 | 3,216 / 5,000 | 2,883 / 5,000 | 0 |
| 7×7 | 3,236 / 5,000 | 2,710 / 5,000 | 0 |
| 8×8 | 2,882 / 5,000 | 2,622 / 5,000 | 0 |

At 8×8, the two distributions yielded 5,504 qualifying boards from 10,000 distinct symmetry classes.
The local validation runtime at the 95th percentile was 294.75 ms for mixed-layout witnesses and
210.94 ms for uniform witnesses.

The independent Full Light oracle also matched all reachable 3×3 and 4×4 states and 10,000
sampled boards at each of 5×5, 6×6, and 7×7. The broad samples yielded 427, 428, and 438
qualifying boards respectively. The production author uses targeted source counts instead.

## Release verification

One in-memory 365-day shadow run generated and checked 3,285 ranked boards and 3,285 different Practice boards across both styles. A separate forced-exhaustion check exercised the strict fallback for all eight brackets outside the Full Light 4×4 rotation. The embedded PostgreSQL rehearsal imports the bundle twice, checks immutable commitments, replays a solution in each style, and verifies the reset leaves Auth identities and new scores in place on a rerun. The staging and live procedures are in the [manual launch checks](Manual_Verification_Guide.md#staging-the-launch).
