# Daily Generator Server Port Contract

_Contract versions: `daily-v1`, `daily-v2`_

This document freezes deterministic Darkenn Daily generators so Supabase Edge
Functions can reproduce the browser's board exactly. The committed fixtures in
`tests/fixtures/daily-v1.json` are the authoritative compatibility check for
the frozen original generator. `daily-v2` is the calibrated active Daily
generator.

## Versioning rule

Never change the behavior described below under an existing generator version.
Any change to identity fields, seed text, hashing, PRNG arithmetic, shuffle
order, move count, retry behavior, board indexing, or toggle rules requires a
new generator version and new fixtures.

## Canonical identity

The canonical identity string is:

```text
daily|YYYY-MM-DD|<gridSize>|<difficulty>|daily-v1
```

Example:

```text
daily|2026-01-01|5|hard|daily-v1
```

Rules:

- `puzzleKey` is the UTC date in zero-padded `YYYY-MM-DD` form.
- `gridSize` is the base-10 integer with no padding.
- `difficulty` is the lowercase key: `easy`, `medium`, `hard`, or `expert`.
- `generatorVersion` is exactly `daily-v1`.
- New Daily Challenge attempts use `daily-v2`; `daily-v1` remains supported for
  already-created attempts and compatibility checks.
- Fields are joined by the ASCII pipe character with no whitespace.

## daily-v1 seed compatibility

The original browser generator predates the canonical identity string. To avoid
changing existing Daily puzzles, `daily-v1` retains this exact PRNG seed input:

```text
darkenn-daily-v1:<puzzleKey>:<gridSize>:<difficulty>
```

Example:

```text
darkenn-daily-v1:2026-01-01:5:hard
```

Do not seed `daily-v1` from the canonical pipe-delimited identity. A future
version may do so, but it must use a different version name.

## Unsigned 32-bit djb2

1. Start with integer `5381`.
2. Read JavaScript UTF-16 code units from left to right.
3. For each code unit, calculate:

   ```text
   hash = ((hash << 5) + hash + codeUnit) >>> 0
   ```

4. `<<` uses JavaScript signed 32-bit semantics.
5. `>>> 0` converts the result to an unsigned 32-bit integer after every code
   unit.

This hash seeds the PRNG. It is deterministic, not cryptographic.

## mulberry32 PRNG

The seed is converted with `seed >>> 0`. Each random number performs these exact
JavaScript operations:

```text
state = (state + 0x6D2B79F5) >>> 0
value = Math.imul(state ^ (state >>> 15), 1 | state)
value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
output = ((value ^ (value >>> 14)) >>> 0) / 4294967296
```

Compatibility requirements:

- `Math.imul` is signed 32-bit multiplication with the low 32 bits retained.
- `^`, `|`, and `>>` use signed 32-bit operands.
- `>>>` is a zero-fill right shift.
- The final division is floating-point and produces a value in `[0, 1)`.
- Do not replace these steps with a generic hash or random library.

Supabase Edge Functions run JavaScript/TypeScript in Deno, so the same operators
can be ported directly.

## Move count and selection

Difficulty fractions are:

| Difficulty | Fraction |
| --- | ---: |
| Easy | `0.25` |
| Medium | `0.45` |
| Hard | `0.65` |
| Expert | `0.80` |

The source move count is:

```text
max(1, round(gridSize * gridSize * difficultyFraction))
```

Create the row-major index array `[0, 1, ..., gridSize² - 1]`. Apply an in-place
Fisher-Yates shuffle from the final index down to `1`:

```text
swapIndex = floor(random() * (index + 1))
swap(items[index], items[swapIndex])
```

Take the first `moveCount` indexes in their shuffled order. Do not sort them.

## Board and toggle rules

- Start from `gridSize²` zeroes.
- Index cells in row-major order from the top-left.
- Apply each selected move in order.
- A move XOR-toggles the selected cell and its direct up, down, left, and right
  neighbours.
- Diagonal cells never change.
- Missing neighbours at board edges are ignored.

This construction guarantees solvability because replaying the source moves
returns the board to all zeroes.

## Solved-board retry

It is possible for source moves to cancel into an all-zero board.

1. Generate and test up to 12 shuffled move sets.
2. Continue the same PRNG stream between retries.
3. If all 12 are solved, generate one more shuffled move set.
4. If that board is also solved, choose one unused cell uniformly from the
   unused indexes using the same PRNG stream and append it.
5. If no unused index exists, choose any cell with
   `floor(random() * cellCount)`.

Do not reset the PRNG between attempts.

## daily-v2 calibrated generation

`daily-v2` keeps the same board indexing, toggle rules, djb2 hash, and
mulberry32 PRNG implementation. It changes the seed and candidate-selection
process so selected Daily difficulty reflects actual minimum solution length.

Candidate seed input:

```text
darkenn-daily-v2:<puzzleKey>:<gridSize>:<difficulty>:<attemptIndex>
```

For each candidate:

1. Pick the configured source move target for the bracket.
2. Apply those unique source moves to an all-off board.
3. Solve the generated board with the GF(2) solver.
4. Accept the first candidate whose minimum solution length is inside the
   configured bracket band.

Daily v2 minimum-move bands:

| Grid | Easy | Medium | Hard | Expert |
| --- | ---: | ---: | ---: | ---: |
| 4x4 | 2-3 | 4 | 5-6 | 7 |
| 5x5 | 5-6 | 7-9 | 10-11 | 12-15 |
| 6x6 | 8-10 | 14-17 | 21-24 | 28-31 |
| 7x7 | 11-13 | 20-23 | 30-34 | 37-42 |

Daily v2 source move targets:

| Grid | Easy | Medium | Hard | Expert |
| --- | ---: | ---: | ---: | ---: |
| 4x4 | 3 | 4 | 6 | 7 |
| 5x5 | 6 | 9 | 11 | 13 |
| 6x6 | 9 | 16 | 23 | 29 |
| 7x7 | 12 | 22 | 32 | 39 |

Use up to 80 candidate attempts, except `4x4 expert`, which uses 256 because
maximum-distance boards are rarer. If no candidate matches, return the closest
candidate and mark the calibration metadata as a fallback. The fallback remains
deterministic and must be validated server-side.

## Diagnostic puzzle hash

Serialize the final board as its row-major zero/one string with no separators.
Hash that string with the same unsigned djb2 algorithm. Format the result as:

```text
djb2-<eight lowercase hexadecimal digits>
```

Example:

```text
djb2-637d9d43
```

The puzzle hash is for diagnostics and client/server mismatch detection. It is
not a security boundary, signature, or proof that a submitted score is valid.

## Server validation gate

Before accepting a server implementation:

1. Run every identity in `tests/fixtures/daily-v1.json` through the server port.
2. Compare the board array, ordered `appliedMoves`, and `puzzleHash` exactly.
3. Reject the port if any fixture differs.
4. Add fixtures rather than replacing existing fixture values.

The future score-submission Edge Function must reconstruct the board from this
contract and replay the submitted move sequence. It must not trust a board or
puzzle hash supplied by the browser.
