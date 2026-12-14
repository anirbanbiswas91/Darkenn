import assert from "node:assert/strict";
import test from "node:test";
import { applySolution, solveBoard } from "../src/solver.js";
import { buildChaseLookup, chase, evaluateChaseResistance, passesV3Policy } from "../src/strategyResistance.js";
import { computeRankedScore, computeRawRankedScore } from "../src/rankedScore.js";

const fixtures = [
  ["11011/11111/10000/00101/11101", 8, [26, 24, 22, 22], false],
  ["1100/1000/1001/1111", 3, [7, 9, 9, 7], true],
  ["01010/11100/10010/10110/01101", 7, [21, 23, 21, 19], false],
  ["111000/010011/000000/101101/111011/110110", 9, [31, 35, 33, 31], false],
  ["1000011/0111101/1100110/0100010/1111001/0000101/1011011", 12, [44, 36, 54, 52], false],
];

function parse(rows) {
  return [...rows.replaceAll("/", "")].map(Number);
}

test("all five PRD fixtures match exact par, direction costs and legal physical replay", () => {
  for (const [rows, par, costs, onePass] of fixtures) {
    const board = parse(rows);
    const size = Math.sqrt(board.length);
    const result = evaluateChaseResistance(board, size);
    assert.equal(result.par, par, rows);
    assert.deepEqual(result.directions.map(({ totalMoves }) => totalMoves), costs, rows);
    assert.equal(result.bestChaseMoves, Math.min(...costs), rows);
    assert.equal(result.allSinglePassFail, !onePass, rows);
    assert.equal(result.eligible, true, rows);
    for (const direction of result.directions) {
      const { firstPassSolved, firstPassMoves, correctionMoves, totalMoves, solved } = direction;
      const physical = [...firstPassMoves, ...correctionMoves];
      assert.equal(firstPassSolved, onePass, rows);
      assert.equal(solved, true, rows);
      assert.ok(applySolution(board, physical, size).every((cell) => cell === 0), rows);
      assert.equal(totalMoves, physical.length, rows);
      if (onePass) assert.deepEqual(correctionMoves, []);
      if (size > 5) assert.equal((totalMoves - par) % 2, 0);
    }
  }
});

test("the reference fixture counts repeated physical presses instead of deduplicating them", () => {
  const [rows] = fixtures[0];
  const { directions } = evaluateChaseResistance(parse(rows), 5);
  for (const { firstPassMoves, correctionMoves, totalMoves } of directions) {
    assert.ok(new Set([...firstPassMoves, ...correctionMoves]).size < totalMoves);
  }
});

test("integer gate boundaries require every minimum and exempt only 4×4 from one-pass failure", () => {
  const boundaries = [[4, 4, 8], [5, 6, 15], [6, 9, 23], [7, 12, 30]];
  for (const [size, par, cost] of boundaries) {
    assert.equal(passesV3Policy({ par, bestChaseMoves: cost, allSinglePassFail: true }, size), true);
    assert.equal(passesV3Policy({ par, bestChaseMoves: cost - 1, allSinglePassFail: true }, size), false);
    assert.equal(passesV3Policy({ par: size === 4 ? 2 : par - 1, bestChaseMoves: cost, allSinglePassFail: true }, size), false);
    assert.equal(passesV3Policy({ par, bestChaseMoves: cost, allSinglePassFail: false }, size), size === 4);
  }
  assert.equal(passesV3Policy({ par: 3, bestChaseMoves: 6, allSinglePassFail: true }, 4), false);
  assert.equal(passesV3Policy({ par: 3, bestChaseMoves: 7, allSinglePassFail: false }, 4), true);
  assert.equal(passesV3Policy({ par: 1, bestChaseMoves: 10, allSinglePassFail: true }, 3), false);
});

test("correction maps every reachable residual to the lightest physical route and lowest tied first mask", () => {
  for (let size = 3; size <= 7; size += 1) {
    const empty = Array(size * size).fill(0);
    const lookup = buildChaseLookup(size);
    const options = Array.from({ length: 2 ** size }, (_, firstMask) => ({
      firstMask,
      ...chase(empty, size, "down", firstMask),
    }));
    for (const residualMask of new Set(options.map((option) => option.residualMask))) {
      const best = options.filter((option) => option.residualMask === residualMask)
        .sort((a, b) => a.moves.length - b.moves.length || a.firstMask - b.firstMask)[0];
      const correction = lookup.get(residualMask);
      assert.equal(correction.firstMask, best.firstMask);
      assert.equal(correction.cost, best.moves.length);
      const residual = best.boardAfter;
      assert.ok(applySolution(residual, best.moves, size).every((cell) => cell === 0));
    }
    assert.equal(lookup.get(0).cost, 0);
  }
});

test("direction transforms preserve a physical solution and its best cost when the board rotates", () => {
  const [rows] = fixtures[3];
  const grid = rows.split("/");
  const size = grid.length;
  const rotated = grid.flatMap((_, column) => grid.map((row) => Number(row[column])).reverse());
  const initial = evaluateChaseResistance(parse(rows), size);
  const result = evaluateChaseResistance(rotated, size);
  assert.equal(result.par, initial.par);
  assert.equal(result.bestChaseMoves, initial.bestChaseMoves);
  assert.equal(result.allSinglePassFail, initial.allSinglePassFail);
  assert.deepEqual(result.directions.map(({ totalMoves }) => totalMoves), [33, 31, 35, 31]);
});

test("empty, unreachable, malformed and too-easy candidates cannot enter a ranked catalogue", () => {
  const empty = Array(16).fill(0);
  const unreachable = empty.with(0, 1);
  assert.equal(solveBoard(unreachable, 4), null);
  assert.deepEqual(evaluateChaseResistance(unreachable, 4).rejectionReasons, ["unsolvable"]);
  assert.deepEqual(evaluateChaseResistance(empty, 4).rejectionReasons, ["empty"]);
  const oneTap = applySolution(empty, [0], 4);
  assert.equal(evaluateChaseResistance(oneTap, 4).eligible, false);
  assert.throws(() => evaluateChaseResistance(empty.with(0, true), 4), /binary/);
  assert.throws(() => evaluateChaseResistance(new Array(16), 4), /binary/);
  assert.throws(() => evaluateChaseResistance(empty.slice(1), 4), /binary/);
  assert.throws(() => chase(empty, 4, "east"), /direction/);
  assert.throws(() => chase(empty, 4, "down", 16), /mask/);
});

test("V3 scoring rounds once, preserves the exact raw ratio, and validates competitive inputs", () => {
  const atPar = { ruleset: "full-light", size: 5, par: 8, moves: 8, elapsedMs: 60_000 };
  const chaseAtSameTime = { ...atPar, moves: 22 };
  assert.equal(computeRankedScore(atPar), 3695);
  assert.equal(computeRankedScore(chaseAtSameTime), 1344);
  assert.equal(computeRankedScore({ ...chaseAtSameTime, elapsedMs: 30_000 }), 1600);
  assert.ok(Math.abs(computeRawRankedScore(chaseAtSameTime) / computeRawRankedScore(atPar) - 8 / 22) < 1e-15);
  for (const overrides of [{ size: 8 }, { par: 0 }, { moves: 7 }, { moves: 9.1 }, { elapsedMs: 0 }, { elapsedMs: Infinity }]) {
    assert.throws(() => computeRankedScore({ ...atPar, ...overrides }));
  }
  assert.equal(computeRankedScore({ ...atPar, ruleset: "half-light", size: 8, elapsedMs: 30_000 }), 10_000);
});
