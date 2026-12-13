import assert from "node:assert/strict";
import test from "node:test";
import { getLayout, toggleStack } from "../src/foldGeometry.js";
import {
  createHalfLightRankedBoardFinder,
  evaluateHalfLightRankedBoard,
  getHalfLightRank,
  halfLightBoardKey,
  halfLightRankedPolicy,
  inspectFixedLayoutChases,
  rankHalfLightFourCatalogue,
} from "../scripts/halfLightRankedCore.mjs";

const MONDAY = "2026-12-14";
const SATURDAY = "2026-12-19";

function deterministicDraw(seed) {
  return (ceiling) => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % ceiling;
  };
}

test("free folds span the expected number of binary board dimensions", () => {
  assert.deepEqual([4, 5, 6, 7, 8].map(getHalfLightRank), [14, 25, 36, 49, 64]);
  assert.equal(rankHalfLightFourCatalogue().reachable, 16_384);
  assert.equal(rankHalfLightFourCatalogue().maximumPar, 6);
});

test("fixed-layout chase rejects mixed stacks and can replay an applicable route", () => {
  const mixed = Array.from({ length: 25 }, (_, cell) => Number(cell === 0));
  assert.ok(inspectFixedLayoutChases(mixed, 5).layouts
    .filter(({ layout }) => layout !== "none").every(({ applicable }) => !applicable));

  const board = toggleStack(Array(25).fill(0), 0, "both");
  const report = inspectFixedLayoutChases(board, 5, { includeMoves: true });
  const folded = report.layouts.find(({ layout }) => layout === "both");
  assert.equal(folded.applicable, true);
  assert.equal(report.best.moves, 1);
  for (const result of folded.directions) {
    const moves = [...result.firstPass, ...result.secondPass];
    assert.equal(moves.length, result.moves);
    assert.ok(moves.every((index) => index < getLayout("both", 5).stacks.length));
    const solved = moves.reduce((state, index) => toggleStack(state, index, "both"), board);
    assert.ok(solved.every((cell) => cell === 0));
  }
});

test("weekday and larger grid policies keep the agreed certified targets", () => {
  assert.equal(halfLightRankedPolicy(MONDAY, 4).par, 3);
  assert.equal(halfLightRankedPolicy(SATURDAY, 4).requireDouble, true);
  assert.deepEqual([5, 6, 7, 8].map((size) => halfLightRankedPolicy(MONDAY, size).par), [5, 5, 6, 7]);
  assert.throws(() => halfLightRankedPolicy("2026-02-30", 4), RangeError);
});

test("ranked candidates carry a checked witness and exclude reserved symmetry classes", () => {
  const find = createHalfLightRankedBoardFinder({ random: deterministicDraw(22671) });
  const saturday = find({ date: SATURDAY, gridSize: 4 });
  assert.equal(saturday.par, 4);
  assert.equal(saturday.requiresDouble, true);
  assert.equal(saturday.solution.length, saturday.par);
  assert.equal(saturday.resistance.classification, "all-fail");
  const nextSaturday = find({ date: SATURDAY, gridSize: 4, reservedKeys: new Set([saturday.key]) });
  assert.notEqual(saturday.key, nextSaturday.key);

  const large = find({ date: MONDAY, gridSize: 6 });
  assert.equal(large.par, 5);
  assert.ok(large.flatPar >= 7);
  assert.ok(large.resistance.best.moves >= 13);
  assert.equal(evaluateHalfLightRankedBoard(large.board, {
    date: MONDAY, gridSize: 6, witness: large.solution,
  }).eligible, true);
  assert.equal(evaluateHalfLightRankedBoard(large.board, {
    date: MONDAY, gridSize: 6, witness: large.solution.slice(1),
  }).eligible, false);
  assert.equal(evaluateHalfLightRankedBoard(Array(36).fill(0), {
    date: MONDAY, gridSize: 6, witness: large.solution,
  }).eligible, false);
});

test("only certified and unreserved fallbacks may cover generation failure", () => {
  const find = createHalfLightRankedBoardFinder({ random: deterministicDraw(88421) });
  const candidate = find({ date: MONDAY, gridSize: 5 });
  const useFallback = createHalfLightRankedBoardFinder({ maxDraws: 0, fallbacks: [candidate] });
  const chosen = useFallback({ date: MONDAY, gridSize: 5 });
  assert.equal(chosen.key, candidate.key);
  assert.equal(chosen.source, "fallback");
  assert.equal(useFallback({ date: MONDAY, gridSize: 5, reservedKeys: new Set([candidate.key]) }), null);

  const side = candidate.gridSize;
  const flipped = Array.from({ length: side }, (_, row) =>
    candidate.board.slice(row * side, (row + 1) * side).reverse()).flat();
  assert.equal(halfLightBoardKey(flipped, side), candidate.key);
  const badFallback = createHalfLightRankedBoardFinder({ maxDraws: 0, fallbacks: [
    { ...candidate, board: candidate.board.slice(1) },
  ] });
  assert.equal(badFallback({ date: MONDAY, gridSize: 5 }), null);
});
