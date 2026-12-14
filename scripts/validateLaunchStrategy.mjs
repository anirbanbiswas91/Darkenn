import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { applySolution, getMinimumMoveCount } from "../src/solver.js";
import { evaluateChaseResistance } from "../src/strategyResistance.js";
import { boardMask, buildFoldAuthoringRules, sampleFoldRoute } from "./authorFoldExpansion.mjs";
import {
  evaluateHalfLightRankedBoard, halfLightBoardKey, inspectFixedLayoutChases, rankHalfLightFourCatalogue,
} from "./halfLightRankedCore.mjs";

const LAYOUTS = ["none", "vertical", "horizontal", "both"];
const HALF_TARGET = { 5: 5, 6: 5, 7: 6, 8: 7 };
const DAY_FOR_4 = ["2000-01-03", "2000-01-04", "2000-01-02"];

function rand(seed) {
  return (limit) => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % limit;
  };
}

function bits(mask, size) {
  return Array.from({ length: size * size }, (_, cell) => Number((mask >> BigInt(cell)) & 1n));
}

function draw(actions, count, random) {
  const pool = [...actions];
  return Array.from({ length: count }, () => pool.splice(random(pool.length), 1)[0]);
}

function tap(board, size, row, column) {
  const here = row * size + column;
  board[here] ^= 1;
  if (row > 0) board[here - size] ^= 1;
  if (row + 1 < size) board[here + size] ^= 1;
  if (column > 0) board[here - 1] ^= 1;
  if (column + 1 < size) board[here + 1] ^= 1;
}

function physicalChase(board, size, firstMask) {
  const lamps = [...board];
  let cost = 0;
  for (let col = 0; col < size; col++) {
    if (firstMask & (1 << col)) {
      tap(lamps, size, 0, col);
      cost++;
    }
  }
  for (let row = 0; row < size - 1; row++) {
    for (let col = 0; col < size; col++) {
      if (lamps[row * size + col]) {
        tap(lamps, size, row + 1, col);
        cost++;
      }
    }
  }
  const residual = lamps.slice(-size).reduce((mask, bit, col) => mask | (bit << col), 0);
  return { cost, residual };
}

function fullOracle(size) {
  const empty = Array(size * size).fill(0);
  const lookup = new Map();
  for (let first = 0; first < 2 ** size; first++) {
    const { cost, residual } = physicalChase(empty, size, first);
    lookup.set(residual, Math.min(lookup.get(residual) ?? Infinity, cost));
  }
  return (board) => {
    let par = Infinity;
    for (let first = 0; first < 2 ** size; first++) {
      const { cost, residual } = physicalChase(board, size, first);
      if (residual === 0) par = Math.min(par, cost);
    }
    const row = (idx) => board.slice(idx * size, (idx + 1) * size);
    const rows = Array.from({ length: size }, (_, index) => row(index));
    const columns = rows[0].map((_, col) => rows.map((line) => line[col]));
    const results = [rows, rows.toReversed(), columns, columns.toReversed()].map((ordered) => {
      const { cost, residual } = physicalChase(ordered.flat(), size, 0);
      return [residual === 0, cost + (lookup.get(residual) ?? Infinity)];
    });
    return { par: Number.isFinite(par) ? par : null, results };
  };
}

function compareFull(board, size, oracle) {
  const independent = oracle(board);
  const result = evaluateChaseResistance(board, size);
  assert.equal(result.par, independent.par);
  if (result.par) {
    assert.deepEqual(result.directions.map(({ firstPassSolved, totalMoves }) => [firstPassSolved, totalMoves]), independent.results);
  }
  return result.eligible;
}

function validateFull(size, samples, seed) {
  const oracle = fullOracle(size);
  const stale = Array(size * size).fill(0);
  const actions = stale.map((_, index) => index);
  const random = rand(seed + size);
  const seen = new Set();
  let draws = 0;
  let qualified = 0;
  const began = performance.now();
  if (size <= 4) {
    for (let mask = 0; mask < 2 ** (size * size); mask++) {
      const board = bits(BigInt(mask), size);
      if (oracle(board).par === null) continue;
      seen.add(mask);
      if (compareFull(board, size, oracle)) qualified++;
    }
  } else {
    const budget = samples * 100;
    while (seen.size < samples) {
      assert.ok(++draws <= budget, "Could not populate the requested Full Light sample.");
      const count = 1 + random(size * size);
      const board = applySolution(stale, draw(actions, count, random), size);
      const key = boardMask(board);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (compareFull(board, size, oracle)) qualified++;
    }
  }
  return { style: "full-light", size, unique: seen.size, qualified, draws, milliseconds: Math.round(performance.now() - began) };
}

function independentFoldEffects(size) {
  const effects = new Set();
  for (const layout of LAYOUTS) {
    const rowsFolded = layout === "horizontal" || layout === "both";
    const columnsFolded = layout === "vertical" || layout === "both";
    const rows = rowsFolded ? Math.ceil(size / 2) : size;
    const cols = columnsFolded ? Math.ceil(size / 2) : size;
    const project = (index, folded) => folded ? Math.max(index, size - 1 - index) - Math.floor(size / 2) : index;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        let effect = 0n;
        for (let cell = 0; cell < size * size; cell++) {
          const distance = Math.abs(project(Math.floor(cell / size), rowsFolded) - row)
            + Math.abs(project(cell % size, columnsFolded) - col);
          if (distance <= 1) effect |= 1n << BigInt(cell);
        }
        effects.add(effect);
      }
    }
  }
  return [...effects];
}

function independentDistanceFour(actions) {
  const distances = new Int8Array(2 ** 16).fill(-1);
  distances[0] = 0;
  let frontier = [0];
  for (let depth = 1; frontier.length; depth++) {
    const next = [];
    for (const mask of frontier) {
      for (const tap of actions) {
        const board = mask ^ tap;
        if (distances[board] !== -1) continue;
        distances[board] = depth;
        next.push(board);
      }
    }
    frontier = next;
  }
  return distances;
}

function independentShorterOracle(actions, target) {
  const byWeight = Array.from({ length: 1 + Math.ceil((target - 1) / 2) }, () => new Set());
  byWeight[0].add(0n);
  function combine(start, weight, mask) {
    if (weight + 1 === byWeight.length) return;
    for (let index = start; index < actions.length; index++) {
      const next = mask ^ actions[index];
      byWeight[weight + 1].add(next);
      combine(index + 1, weight + 1, next);
    }
  }
  combine(0, 0, 0n);
  const combinations = byWeight.map((masks) => [...masks]);
  return (board) => {
    for (let length = 0; length < target; length++) {
      const left = Math.floor(length / 2);
      const right = length - left;
      for (const mask of combinations[left]) {
        if (byWeight[right].has(board ^ mask)) return length;
      }
    }
    return target;
  };
}

function validateHalfFour() {
  const actions = independentFoldEffects(4).map(Number);
  const distances = independentDistanceFour(actions);
  assert.deepEqual(distances, rankHalfLightFourCatalogue().all);
  let reachable = 0;
  let qualified = 0;
  let maximum = 0;
  let singlePass = 0;
  let twoPass = 0;
  let saturday = 0;
  const pars = {};
  for (let mask = 1; mask < distances.length; mask++) {
    const par = distances[mask];
    if (par < 0) continue;
    reachable++;
    maximum = Math.max(par, maximum);
    const board = bits(BigInt(mask), 4);
    const chases = inspectFixedLayoutChases(board, 4);
    pars[par] = (pars[par] ?? 0) + 1;
    if (chases.layouts.some(({ directions }) => directions.some((direction) => direction.singlePass))) singlePass++;
    if (chases.best) twoPass++;
    if (par < 3 || par > 5) continue;
    const flat = getMinimumMoveCount(board, 4);
    if (flat !== null) continue;
    const result = evaluateHalfLightRankedBoard(board, { date: DAY_FOR_4[par - 3], gridSize: 4 });
    if (result.eligible) {
      assert.equal(result.par, par);
      qualified++;
    }
    if (par === 4 && evaluateHalfLightRankedBoard(board, { date: "2000-01-01", gridSize: 4 }).eligible) saturday++;
  }
  assert.equal(reachable, 16_383);
  assert.equal(maximum, 6);
  return { style: "half-light", size: 4, unique: reachable, maximum, pars, singlePass, twoPass, qualified, saturday };
}

function percentiles(values) {
  const sorted = values.toSorted((a, b) => a - b);
  return [0.5, 0.95, 0.99].map((fraction) => Math.round(sorted[Math.floor(sorted.length * fraction)] * 100) / 100);
}

function validateHalf(size, samples, seed) {
  if (size === 4) return validateHalfFour();
  const target = HALF_TARGET[size];
  const rules = buildFoldAuthoringRules(size, target);
  const actions = independentFoldEffects(size);
  assert.deepEqual(new Set(actions), new Set(rules.all.map(({ mask }) => mask)));
  const oracle = independentShorterOracle(actions, target);
  const random = rand(seed + 31 * size);
  const seen = new Set();
  const totals = {};
  for (const source of ["mixed", "uniform"]) {
    const times = [];
    const pars = {};
    let qualified = 0;
    let allFail = 0;
    let draws = 0;
    const count = source === "mixed" ? Math.ceil(samples / 2) : Math.floor(samples / 2);
    while (times.length < count) {
      assert.ok(++draws <= count * 100 + 100, "Could not populate the requested Half Light sample.");
      const witness = source === "mixed" ? sampleFoldRoute(rules, LAYOUTS, target, random) : draw(rules.all, target, random);
      const mask = witness.reduce((board, move) => board ^ move.mask, 0n);
      if (!mask) continue;
      const board = bits(mask, size);
      const key = halfLightBoardKey(board, size);
      if (seen.has(key)) continue;
      seen.add(key);
      const began = performance.now();
      const par = oracle(mask);
      assert.equal(rules.hasShortRoute(mask), par < target);
      pars[par] = (pars[par] ?? 0) + 1;
      const result = evaluateHalfLightRankedBoard(board, { date: "2000-01-01", gridSize: size, witness });
      if (result.eligible) {
        assert.equal(result.par, par);
        qualified++;
        if (!result.resistance.best) allFail++;
      }
      times.push(performance.now() - began);
    }
    totals[source] = { unique: times.length, draws, pars, qualified, allFail, millisecondsP50P95P99: percentiles(times) };
  }
  return { style: "half-light", size, unique: seen.size, ...totals };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    samples: { type: "string", default: "10000" }, seed: { type: "string", default: "20261208" },
    style: { type: "string", default: "both" }, size: { type: "string" },
  } });
  const samples = Number(values.samples);
  const seed = Number(values.seed);
  const size = values.size === undefined ? null : Number(values.size);
  assert.ok(Number.isSafeInteger(samples) && samples > 1 && Number.isSafeInteger(seed));
  assert.ok(["both", "full-light", "half-light"].includes(values.style));
  for (const [style, sizes, validate] of [["full-light", [3, 4, 5, 6, 7], validateFull],
    ["half-light", [4, 5, 6, 7, 8], validateHalf]]) {
    if (values.style !== "both" && values.style !== style) continue;
    for (const grid of sizes.filter((grid) => size === null || grid === size)) {
      console.log(JSON.stringify({ seed, ...validate(grid, samples, seed) }));
    }
  }
}
