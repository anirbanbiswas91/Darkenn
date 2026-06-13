import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { isBoardSolved } from "../src/board.js";
import { DIFFICULTY_CONFIG, GENERATOR_VERSION } from "../src/config.js";
import {
  DAILY_GENERATOR_V1,
  DAILY_GENERATOR_VERSION,
  createPuzzleHash,
  generateDailyPuzzle,
  getDailySeedInput,
  serializeDailyIdentity,
} from "../src/dailyPuzzleGenerator.js";
import {
  getDailyMinMoveBand,
  isMinMovesInBand,
} from "../src/dailyDifficulty.js";
import { applySolution, solveBoard } from "../src/solver.js";

const fixtureDocument = JSON.parse(
  readFileSync(
    new URL("./fixtures/daily-v1.json", import.meta.url),
    "utf8",
  ),
);

function generate(fixture) {
  return generateDailyPuzzle(
    fixture.puzzleKey,
    fixture.gridSize,
    fixture.difficulty,
    DIFFICULTY_CONFIG,
    fixture.generatorVersion,
  );
}

test("daily-v1 identity and seed serialization are frozen", () => {
  const identity = {
    puzzleKey: "2026-01-01",
    gridSize: 5,
    difficulty: "hard",
    generatorVersion: "daily-v1",
  };

  assert.equal(DAILY_GENERATOR_V1, "daily-v1");
  assert.equal(GENERATOR_VERSION, DAILY_GENERATOR_VERSION);
  assert.equal(DAILY_GENERATOR_VERSION, "daily-v2");
  assert.equal(
    serializeDailyIdentity(identity),
    "daily|2026-01-01|5|hard|daily-v1",
  );
  assert.equal(
    getDailySeedInput(identity),
    "darkenn-daily-v1:2026-01-01:5:hard",
  );
});

test("daily-v1 fixture outputs have not drifted", async (context) => {
  assert.equal(fixtureDocument.generatorVersion, DAILY_GENERATOR_V1);

  for (const fixture of fixtureDocument.fixtures) {
    await context.test(
      `${fixture.gridSize}x${fixture.gridSize} ${fixture.difficulty}`,
      () => {
        const result = generate(fixture);

        assert.deepEqual(result.board, fixture.expectedBoard);
        assert.deepEqual(result.appliedMoves, fixture.expectedAppliedMoves);
        assert.equal(result.puzzleHash, fixture.expectedPuzzleHash);
        assert.equal(
          result.canonicalIdentity,
          serializeDailyIdentity(fixture),
        );
      },
    );
  }
});

test("same identity always produces identical output", () => {
  const fixture = fixtureDocument.fixtures[3];

  assert.deepEqual(generate(fixture), generate(fixture));
});

test("date and bracket changes produce different puzzles", () => {
  const fixture = fixtureDocument.fixtures[0];
  const base = generate(fixture);
  const nextDate = generate({ ...fixture, puzzleKey: "2026-01-02" });
  const nextBracket = generate({
    ...fixture,
    gridSize: 5,
    difficulty: "hard",
  });

  assert.notDeepEqual(nextDate.board, base.board);
  assert.notEqual(nextDate.puzzleHash, base.puzzleHash);
  assert.notDeepEqual(nextBracket.board, base.board);
  assert.notEqual(nextBracket.puzzleHash, base.puzzleHash);
});

test("every frozen fixture is binary, unsolved, and solver-verifiable", async (context) => {
  for (const fixture of fixtureDocument.fixtures) {
    await context.test(
      `${fixture.gridSize}x${fixture.gridSize} ${fixture.difficulty}`,
      () => {
        const result = generate(fixture);
        const solution = solveBoard(result.board, fixture.gridSize);

        assert.equal(result.board.length, fixture.gridSize ** 2);
        assert.ok(result.board.every((cell) => cell === 0 || cell === 1));
        assert.equal(isBoardSolved(result.board), false);
        assert.equal(
          new Set(result.appliedMoves).size,
          result.appliedMoves.length,
        );
        assert.ok(solution);
        assert.equal(
          isBoardSolved(
            applySolution(
              result.board,
              solution.moveIndexes,
              fixture.gridSize,
            ),
          ),
          true,
        );
        assert.equal(createPuzzleHash(result.board), result.puzzleHash);
      },
    );
  }
});

test("Daily generation never calls Math.random", () => {
  const originalRandom = Math.random;
  Math.random = () => {
    throw new Error("Daily must not use Math.random");
  };

  try {
    generate(fixtureDocument.fixtures[0]);
  } finally {
    Math.random = originalRandom;
  }
});

test("unknown generator versions are rejected instead of drifting", () => {
  const fixture = fixtureDocument.fixtures[0];

  assert.throws(
    () => generate({ ...fixture, generatorVersion: "daily-v3" }),
    /Unsupported Daily generator version/,
  );
  assert.throws(
    () => createPuzzleHash([0, 1, 2]),
    /binary board/,
  );
});

test("daily-v2 generates calibrated deterministic puzzles", () => {
  const puzzleKey = "2026-06-13";
  const brackets = [
    { gridSize: 4, difficulty: "medium" },
    { gridSize: 4, difficulty: "expert" },
    { gridSize: 5, difficulty: "hard" },
    { gridSize: 7, difficulty: "expert" },
  ];

  for (const bracket of brackets) {
    const result = generateDailyPuzzle(
      puzzleKey,
      bracket.gridSize,
      bracket.difficulty,
      DIFFICULTY_CONFIG,
      DAILY_GENERATOR_VERSION,
    );
    const repeated = generateDailyPuzzle(
      puzzleKey,
      bracket.gridSize,
      bracket.difficulty,
      DIFFICULTY_CONFIG,
      DAILY_GENERATOR_VERSION,
    );
    const band = getDailyMinMoveBand(bracket.gridSize, bracket.difficulty);

    assert.deepEqual(result, repeated);
    assert.equal(result.calibrationMatched, true);
    assert.equal(result.fallbackReason, undefined);
    assert.ok(result.calibrationAttempt >= 1);
    assert.ok(isMinMovesInBand(result.minMoves, band));
    assert.deepEqual(result.solution, solveBoard(result.board, bracket.gridSize).moveIndexes);
    assert.equal(
      result.canonicalIdentity,
      serializeDailyIdentity({
        puzzleKey,
        ...bracket,
        generatorVersion: DAILY_GENERATOR_VERSION,
      }),
    );
    assert.match(result.puzzleSeed, /^darkenn-daily-v2:/);
  }
});

test("daily-v2 fixture outputs do not reuse daily-v1 boards", () => {
  const fixture = fixtureDocument.fixtures[2];
  const v1 = generate(fixture);
  const v2 = generateDailyPuzzle(
    fixture.puzzleKey,
    fixture.gridSize,
    fixture.difficulty,
    DIFFICULTY_CONFIG,
    DAILY_GENERATOR_VERSION,
  );

  assert.notEqual(v2.puzzleHash, v1.puzzleHash);
  assert.notDeepEqual(v2.board, v1.board);
  assert.equal(v2.canonicalIdentity.endsWith("|daily-v2"), true);
});
