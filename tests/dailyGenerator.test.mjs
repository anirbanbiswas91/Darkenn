import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { isBoardSolved } from "../src/board.js";
import { DIFFICULTY_CONFIG, GENERATOR_VERSION } from "../src/config.js";
import {
  DAILY_GENERATOR_VERSION,
  createPuzzleHash,
  generateDailyPuzzle,
  getDailySeedInput,
  serializeDailyIdentity,
} from "../src/dailyPuzzleGenerator.js";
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

  assert.equal(GENERATOR_VERSION, DAILY_GENERATOR_VERSION);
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
  assert.equal(fixtureDocument.generatorVersion, DAILY_GENERATOR_VERSION);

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
    () => generate({ ...fixture, generatorVersion: "daily-v2" }),
    /Unsupported Daily generator version/,
  );
  assert.throws(
    () => createPuzzleHash([0, 1, 2]),
    /binary board/,
  );
});
