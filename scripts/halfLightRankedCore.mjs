import { randomInt } from "node:crypto";
import { assertBinaryBoard, CHASE_DIRECTIONS, simulateRectChase } from "../src/lightChase.js";
import { getLayout, toggleStack } from "../src/foldGeometry.js";
import { getMinimumMoveCount } from "../src/solver.js";
import {
  actionGroups, boardMask, buildFoldAuthoringRules, canonicalBoard, distances4, sampleFoldRoute,
} from "./authorFoldExpansion.mjs";

export const HALF_LIGHT_RANKED_VERSION = "half-light-daily-v1";
const LAYOUTS = ["none", "vertical", "horizontal", "both"];
const LARGE_PAR = { 5: 5, 6: 5, 7: 6, 8: 7 };
const LAYOUT_RULES = new Map();
let fourCatalogue;

function boardFromMask(mask, size) {
  return Array.from({ length: size * size }, (_, index) => Number((BigInt(mask) >> BigInt(index)) & 1n));
}

export function halfLightBoardKey(board, size) {
  assertBinaryBoard(board, size, size);
  const rows = Array.from({ length: size }, (_, row) => board.slice(row * size, (row + 1) * size).join(""));
  return `${size}:${canonicalBoard(rows.join("/")).replaceAll("/", "")}`;
}

export function getHalfLightRank(size) {
  const basis = [];
  for (const { mask } of Object.values(actionGroups(size)).flat()) {
    let column = mask;
    for (let bit = size * size - 1; column && bit >= 0; bit--) {
      if (!(column & (1n << BigInt(bit)))) continue;
      if (basis[bit]) column ^= basis[bit];
      else {
        basis[bit] = column;
        break;
      }
    }
  }
  return basis.filter(Boolean).length;
}

export function inspectFixedLayoutChases(board, size, { includeMoves = false } = {}) {
  assertBinaryBoard(board, size, size);
  let best = null;
  const layouts = LAYOUTS.map((layout) => {
    const { rows, columns, stacks } = getLayout(layout, size);
    const lamps = stacks.map(([cell]) => board[cell]);
    if (stacks.some((stack, index) => stack.some((cell) => board[cell] !== lamps[index]))) {
      return { layout, applicable: false, directions: [] };
    }
    const directions = CHASE_DIRECTIONS.map((direction) => {
      const chase = simulateRectChase(lamps, rows, columns, direction);
      if (chase.solved && (!best || chase.totalMoves < best.moves)) best = { layout, direction, moves: chase.totalMoves };
      return {
        direction,
        singlePass: chase.firstPassSolved,
        solved: chase.solved,
        moves: chase.totalMoves,
        ...(includeMoves ? { firstPass: chase.firstPassMoves, secondPass: chase.correctionMoves } : {}),
      };
    });
    return { layout, applicable: true, directions };
  });
  return { layouts, best, classification: best ? "solved" : "all-fail" };
}

export function halfLightRankedPolicy(date, size) {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new RangeError("Expected a valid UTC date.");
  }
  if (size === 4) {
    const day = parsed.getUTCDay();
    return { par: [5, 3, 4, 4, 3, 4, 4][day], requireDouble: day === 6 };
  }
  if (!Number.isInteger(size) || !Object.hasOwn(LARGE_PAR, size)) throw new RangeError("Invalid Half Light grid.");
  return { par: LARGE_PAR[size], requireDouble: false };
}

export function rankHalfLightFourCatalogue() {
  if (fourCatalogue) return fourCatalogue;
  const groups = actionGroups(4);
  const actions = Object.values(groups).flat();
  const all = distances4(actions);
  const singles = distances4([...groups.none, ...groups.vertical, ...groups.horizontal]);
  const flat = distances4(groups.none);
  let reachable = 0;
  let maximumPar = 0;
  const buckets = new Map();
  for (let mask = 0; mask < all.length; mask++) {
    const par = all[mask];
    if (par < 0) continue;
    reachable++;
    maximumPar = Math.max(maximumPar, par);
    if (par < 3 || par > 5 || flat[mask] !== -1) continue;
    const key = `${par}:${singles[mask] !== par}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(mask);
  }
  fourCatalogue = { reachable, maximumPar, all, flat, singles, actions, buckets };
  return fourCatalogue;
}

function getLargeRules(size, par) {
  const key = `${size}:${par}`;
  if (!LAYOUT_RULES.has(key)) LAYOUT_RULES.set(key, buildFoldAuthoringRules(size, par));
  return LAYOUT_RULES.get(key);
}

function shortestFourWitness(mask, { all, actions }) {
  const witness = [];
  while (mask) {
    const move = actions.find(({ mask: tap }) => all[mask ^ Number(tap)] === all[mask] - 1);
    witness.push(move);
    mask ^= Number(move.mask);
  }
  return witness;
}

function replayWitness(board, size, witness) {
  if (!Array.isArray(witness)) return false;
  for (const { layout, index } of witness) {
    if (!LAYOUTS.includes(layout) || !Number.isInteger(index) || index < 0 || index >= getLayout(layout, size).stacks.length) return false;
    board = toggleStack(board, index, layout);
  }
  return board.every((light) => light === 0);
}

export function evaluateHalfLightRankedBoard(board, { date, gridSize, witness } = {}) {
  assertBinaryBoard(board, gridSize, gridSize);
  const target = halfLightRankedPolicy(date, gridSize);
  if (!board.includes(1)) return { eligible: false, reason: "empty" };
  const mask = boardMask(board);
  let flatPar;
  let solution = witness;
  let requiresDouble = false;
  if (gridSize === 4) {
    const catalogue = rankHalfLightFourCatalogue();
    const index = Number(mask);
    if (catalogue.all[index] !== target.par) return { eligible: false, reason: "par" };
    flatPar = catalogue.flat[index] === -1 ? null : catalogue.flat[index];
    requiresDouble = catalogue.singles[index] !== target.par;
    if (flatPar !== null || requiresDouble !== target.requireDouble) return { eligible: false, reason: "fold" };
    solution ??= shortestFourWitness(index, catalogue);
  } else {
    flatPar = getMinimumMoveCount(board, gridSize);
    if (flatPar !== null && flatPar < target.par + 2) return { eligible: false, reason: "flat_gap" };
  }
  if (solution?.length !== target.par || !replayWitness(board, gridSize, solution)) return { eligible: false, reason: "witness" };
  if (gridSize > 4 && getLargeRules(gridSize, target.par).hasShortRoute(mask)) return { eligible: false, reason: "par" };
  const resistance = inspectFixedLayoutChases(board, gridSize);
  const eligible = !resistance.best || resistance.best.moves * 2 >= 5 * target.par;
  return { board, gridSize, par: target.par, flatPar, requiresDouble, eligible, resistance,
    key: halfLightBoardKey(board, gridSize), solution: solution.map(({ layout, index }) => ({ layout, index })) };
}

export function createHalfLightRankedBoardFinder({ random = randomInt, maxDraws = 4096, fallbacks = [] } = {}) {
  return ({ date, gridSize, reservedKeys = new Set() }) => {
    const target = halfLightRankedPolicy(date, gridSize);
    if (gridSize === 4 && maxDraws > 0) {
      const pool = rankHalfLightFourCatalogue().buckets.get(`${target.par}:${target.requireDouble}`) ?? [];
      const start = pool.length ? random(pool.length) : 0;
      for (let offset = 0; offset < Math.min(pool.length, maxDraws); offset++) {
        const board = boardFromMask(pool[(start + offset) % pool.length], gridSize);
        if (reservedKeys.has(halfLightBoardKey(board, gridSize))) continue;
        const result = evaluateHalfLightRankedBoard(board, { date, gridSize });
        if (result.eligible) return { ...result, source: "catalogue" };
      }
    } else if (gridSize > 4 && maxDraws > 0) {
      const rules = getLargeRules(gridSize, target.par);
      for (let draw = 0; draw < maxDraws; draw++) {
        const witness = sampleFoldRoute(rules, LAYOUTS, target.par, random);
        const mask = witness.reduce((value, tap) => value ^ tap.mask, 0n);
        if (!mask) continue;
        const board = boardFromMask(mask, gridSize);
        if (reservedKeys.has(halfLightBoardKey(board, gridSize))) continue;
        const result = evaluateHalfLightRankedBoard(board, { date, gridSize, witness });
        if (result.eligible) return { ...result, source: "generated" };
      }
    }

    for (const fallback of fallbacks) {
      if (fallback.gridSize !== gridSize || reservedKeys.has(fallback.key)) continue;
      try {
        const result = evaluateHalfLightRankedBoard(fallback.board, { date, gridSize, witness: fallback.solution });
        if (result.eligible && !reservedKeys.has(result.key)) return { ...result, source: "fallback" };
      } catch (error) {
        if (!(error instanceof TypeError || error instanceof RangeError)) throw error;
      }
    }
    return null;
  };
}
