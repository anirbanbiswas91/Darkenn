import { assertBinaryBoard, buildRectChaseLookup, chaseRect, CHASE_DIRECTIONS, simulateRectChase } from "./lightChase.js";
import { solveBoard } from "./solver.js";

const MIN_PAR = { 4: 3, 5: 6, 6: 9, 7: 12 };
const MIN_EXTRA = { 4: 4, 5: 6, 6: 8, 7: 10 };

export function chase(board, size, direction, firstMask = 0) {
  return chaseRect(board, size, size, direction, firstMask);
}

export function buildChaseLookup(size) {
  return buildRectChaseLookup(size, size);
}

function gateFailures({ par, bestChaseMoves, allSinglePassFail }, size) {
  if (!Object.hasOwn(MIN_PAR, size)) return ["invalid_grid"];
  const failures = [];
  if (!Number.isSafeInteger(par) || par < MIN_PAR[size]) failures.push("par");
  if (!Number.isSafeInteger(bestChaseMoves) || (size === 4 ? bestChaseMoves < 2 * par : 2 * bestChaseMoves < 5 * par)) {
    failures.push("resistance");
  }
  if (bestChaseMoves - par < MIN_EXTRA[size]) failures.push("extra_moves");
  if (size !== 4 && allSinglePassFail !== true) failures.push("single_pass");
  return failures;
}

export function passesV3Policy(result, size) {
  return gateFailures(result, size).length === 0;
}

function tierFor(par, cost) {
  if (2 * cost >= 5 * par) return "expert";
  if (4 * cost >= 7 * par) return "hard";
  if (10 * cost >= 13 * par) return "medium";
  return "trivial";
}

export function evaluateChaseResistance(board, size) {
  assertBinaryBoard(board, size, size);
  const solution = solveBoard(board, size);
  const par = solution?.moveCount ?? null;
  const result = { gridSize: size, isSolvable: solution !== null, par };
  if (!par) return { ...result, eligible: false, rejectionReasons: [solution ? "empty" : "unsolvable"] };

  const directions = CHASE_DIRECTIONS.map((direction) => simulateRectChase(board, size, size, direction));
  if (directions.some(({ solved }) => !solved)) throw new Error("A solvable Lights Out board has no chase correction.");
  const best = directions.reduce((left, right) => right.totalMoves < left.totalMoves ? right : left);
  if (best.totalMoves < par) throw new Error("Chase result contradicts exact par.");

  const diagnostics = {
    ...result,
    directions,
    bestDirection: best.direction,
    bestChaseMoves: best.totalMoves,
    extraMoves: best.totalMoves - par,
    resistance: best.totalMoves / par,
    allSinglePassFail: directions.every(({ firstPassSolved }) => !firstPassSolved),
    tier: tierFor(par, best.totalMoves),
  };
  const rejectionReasons = gateFailures(diagnostics, size);
  return { ...diagnostics, eligible: rejectionReasons.length === 0, rejectionReasons };
}
