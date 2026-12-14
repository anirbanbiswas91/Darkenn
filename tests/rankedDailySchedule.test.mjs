import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { getDailyMinMoveBand, isMinMovesInBand } from "../src/dailyDifficulty.js";
import { createSeededRandom } from "../src/dailyPuzzleGenerator.js";
import { PUZZLES } from "../src/foldGame.js";
import { toggleStack } from "../src/foldGeometry.js";
import { getMinimumMoveCount } from "../src/solver.js";
import { actionGroups, boardMask, distances4 } from "../scripts/authorFoldExpansion.mjs";
import {
  canonicalRankedBoard,
  generateRankedSchedule,
  getRankedScheduleCoverage,
  verifyRankedSchedule,
} from "../scripts/authorRankedDaily.mjs";

function fixtureRandom(seed) {
  const next = createSeededRandom(seed);
  return (limit) => Math.floor(next() * limit);
}

const monday = "2096-02-27";
const scheduleDays = 14;
const privateSchedule = generateRankedSchedule(monday, { days: scheduleDays, random: fixtureRandom(81) });

test("authors six verified brackets per day with distinct ranked and practice boards", () => {
  assert.equal(privateSchedule.length, scheduleDays * 6);
  assert.equal(new Set(privateSchedule.map(({ puzzle_date }) => puzzle_date)).size, scheduleDays);
  const full = privateSchedule.filter(({ ruleset }) => ruleset === "full-light");
  assert.deepEqual(full.slice(0, 7).map(({ grid_size, difficulty }) => [grid_size, difficulty]), [
    [4, "medium"], [5, "medium"], [4, "hard"], [6, "medium"],
    [5, "hard"], [7, "medium"], [6, "hard"],
  ]);
  assert.equal(full[2].puzzle_date, "2096-02-29");
  assert.equal(full[3].puzzle_date, "2096-03-01");
  for (const row of full) {
    const { grid_size, difficulty, par, board, practice_board } = row;
    assert.ok(isMinMovesInBand(par, getDailyMinMoveBand(grid_size, difficulty)));
    assert.equal(getMinimumMoveCount(board, grid_size), par);
    assert.equal(getMinimumMoveCount(practice_board, grid_size), par);
  }

  const seen = new Set(PUZZLES.map(({ initialBoard, size }) => canonicalRankedBoard(initialBoard, size)));
  for (const row of privateSchedule) {
    for (const board of [row.board, row.practice_board]) {
      const key = canonicalRankedBoard(board, row.grid_size);
      assert.equal(seen.has(key), false);
      seen.add(key);
    }
  }
  assert.doesNotThrow(() => verifyRankedSchedule(privateSchedule));
});

test("4×4 Half Light cannot clear flat and Saturday requires two folds to match par", () => {
  const half = privateSchedule.filter(({ ruleset, grid_size }) => ruleset === "half-light" && grid_size === 4);
  assert.deepEqual(half.slice(0, 7).map(({ par }) => par), [3, 4, 4, 3, 4, 4, 5]);
  const { none, vertical, horizontal, both } = actionGroups(4);
  const single = [...none, ...vertical, ...horizontal];
  const allDistances = distances4([...single, ...both]);
  const singleDistances = distances4(single);
  for (const { puzzle_date, grid_size, board, par } of half) {
    assert.equal(grid_size, 4);
    assert.equal(getMinimumMoveCount(board, 4), null);
    const mask = Number(boardMask(board));
    assert.equal(allDistances[mask], par);
    if (new Date(puzzle_date).getUTCDay() === 6) {
      assert.ok(singleDistances[mask] === -1 || singleDistances[mask] > par);
    }
  }
});

test("larger Half Light grids certify par and keep flat-only solves at least two taps over", () => {
  const larger = privateSchedule.filter(({ ruleset, grid_size }) => ruleset === "half-light" && grid_size > 4);
  assert.deepEqual(larger.slice(0, 4).map(({ par }) => par), [5, 5, 6, 7]);
  for (const { board, practice_board, par, grid_size: size } of larger) {
    for (const lights of [board, practice_board]) {
      const flat = getMinimumMoveCount(lights, size);
      assert.ok(flat === null || flat >= par + 2, `${size}×${size} flat minimum ${flat}`);
    }
  }

  const bracket = larger.find(({ grid_size }) => grid_size === 8);
  const tooEasy = toggleStack(Array(64).fill(0), 0, "both");
  assert.throws(() => verifyRankedSchedule([{
    ...bracket,
    board: tooEasy,
    canonical_key: canonicalRankedBoard(tooEasy, 8),
  }]), /Unverified ranked par/);
});

test("validates imported 8×8 ranked and practice boards without generation witnesses", async () => {
  const { verifyRankedSchedule: verifyImported } = await import("../scripts/authorRankedDaily.mjs?imported");
  const bracket = privateSchedule.find(({ grid_size }) => grid_size === 8);
  assert.doesNotThrow(() => verifyImported([bracket]));
});

test("existing schedules reserve both previously ranked and previously practiced patterns", () => {
  const extension = generateRankedSchedule("2096-03-12", {
    days: 2,
    history: privateSchedule,
    random: fixtureRandom(167),
  });
  assert.equal(extension.length, 12);
  assert.doesNotThrow(() => verifyRankedSchedule([...privateSchedule, ...extension]));

  assert.deepEqual(generateRankedSchedule(monday, { days: scheduleDays, history: privateSchedule }), []);
  const rank = privateSchedule[0].board;
  const mirrored = rank.flatMap((_, i) => [rank[Math.floor(i / 4) * 4 + 3 - (i % 4)]]);
  assert.equal(canonicalRankedBoard(rank, 4), canonicalRankedBoard(mirrored, 4));
  assert.throws(() => verifyRankedSchedule([{ ...privateSchedule[0], practice_board: mirrored }]), /Repeated practice board/);
  assert.throws(() => generateRankedSchedule("2096-02-30"), /valid UTC date/);
});

test("fills only missing Half Light brackets when extending an older schedule", () => {
  const history = privateSchedule.filter(({ puzzle_date, ruleset, grid_size }) =>
    puzzle_date === monday && (ruleset === "full-light" || grid_size === 4));
  const added = generateRankedSchedule(monday, { days: 1, history, random: fixtureRandom(223) });
  assert.deepEqual(added.map(({ ruleset, grid_size }) => [ruleset, grid_size]), [
    ["half-light", 5], ["half-light", 6], ["half-light", 7], ["half-light", 8],
  ]);
  assert.doesNotThrow(() => verifyRankedSchedule([...history, ...added]));
});

test("the authoring CLI cannot write an unpublished schedule to the repository", () => {
  const script = fileURLToPath(new URL("../scripts/authorRankedDaily.mjs", import.meta.url));
  const output = fileURLToPath(new URL("../private-ranked-schedule.sql", import.meta.url));
  const run = spawnSync(process.execPath, [script, "--start", monday, "--history", "unused", "--out", output], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /cannot be written inside the repository/);
  assert.equal(run.stdout, "");
});

test("coverage detects a gap in any bracket rather than counting later rows", () => {
  const complete = {
    "full-light": scheduleDays,
    "half-light:4": scheduleDays,
    "half-light:5": scheduleDays,
    "half-light:6": scheduleDays,
    "half-light:7": scheduleDays,
    "half-light:8": scheduleDays,
  };
  assert.deepEqual(getRankedScheduleCoverage(privateSchedule, monday), complete);
  const withoutWednesday = privateSchedule.filter(({ puzzle_date, ruleset, grid_size }) =>
    puzzle_date !== "2096-02-29" || ruleset !== "half-light" || grid_size !== 7);
  assert.deepEqual(getRankedScheduleCoverage(withoutWednesday, monday), { ...complete, "half-light:7": 2 });
  const wrongFullLightSize = privateSchedule.map((row) => row.puzzle_date === "2096-02-29" && row.ruleset === "full-light"
    ? { ...row, grid_size: 7 }
    : row);
  assert.deepEqual(getRankedScheduleCoverage(wrongFullLightSize, monday), { ...complete, "full-light": 2 });
});
