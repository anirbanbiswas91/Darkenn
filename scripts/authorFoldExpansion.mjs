import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getLayout, toggleStack } from "../src/foldGeometry.js";
import { getMinimumMoveCount } from "../src/solver.js";

const LAYOUTS = ["none", "vertical", "horizontal", "both"];
const ROUTE_LAYOUTS = [
  ["none", "vertical", "both"],
  ["none", "horizontal", "both"],
  ["vertical", "horizontal", "both"],
  LAYOUTS,
];
const BOARDS = new Map([
  [13, "1110/1111/0100/0000"],
  [24, "0101/0110/0011/1000"],
]);
const CHAPTERS = [
  { size: 5, targets: [5, 6, 7, 8], minimum: 4, title: "Lantern" },
  { size: 6, targets: [8, 9, 10, 11], minimum: 5, title: "Reflection" },
  { size: 7, targets: [11, 12, 13, 14], minimum: 6, title: "Shadow" },
  { size: 8, targets: [14, 16, 18, 20], minimum: 7, title: "Night" },
];

export function boardMask(board) {
  return board.reduce((mask, light, index) => mask | (BigInt(light) << BigInt(index)), 0n);
}

function boardBits(rows) {
  return [...rows.replaceAll("/", "")].map(Number);
}

function rowsFromMask(mask, size) {
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => String((mask >> BigInt(row * size + col)) & 1n)).join(""),
  ).join("/");
}

export function canonicalBoard(rows) {
  const size = rows.indexOf("/");
  let board = rows.split("/");
  let canonical = rows;
  for (let rotation = 0; rotation < 4; rotation += 1) {
    const current = board.join("/");
    const mirror = board.map((row) => [...row].reverse().join("")).join("/");
    if (current < canonical) canonical = current;
    if (mirror < canonical) canonical = mirror;
    board = Array.from({ length: size }, (_, row) => board.map((line) => line[row]).reverse().join(""));
  }
  return canonical;
}

export function actionGroups(size) {
  const dark = Array(size * size).fill(0);
  return Object.fromEntries(LAYOUTS.map((layout) => [layout, getLayout(layout, size).stacks.map((_, index) => ({
    layout,
    index,
    mask: boardMask(toggleStack(dark, index, layout)),
  }))]));
}

export function distances4(moves) {
  const masks = moves.map(({ mask }) => Number(mask));
  const distances = new Int8Array(65_536).fill(-1);
  const queue = new Uint16Array(65_536);
  distances[0] = 0;
  let reached = 1;
  for (let index = 0; index < reached; index += 1) {
    const board = queue[index];
    for (const mask of masks) {
      const next = board ^ mask;
      if (distances[next] !== -1) continue;
      distances[next] = distances[board] + 1;
      queue[reached] = next;
      reached += 1;
    }
  }
  return distances;
}

function smallSums(masks, limit) {
  const sums = new Set([0n]);
  function addSums(startIndex, left, sum) {
    if (left === 0) return;
    for (let index = startIndex; index < masks.length; index += 1) {
      const next = sum ^ masks[index];
      sums.add(next);
      addSums(index + 1, left - 1, next);
    }
  }
  addSums(0, limit, 0n);
  return sums;
}

function buildRules(size, minimum) {
  const groups = actionGroups(size);
  const single = LAYOUTS.slice(0, 3).flatMap((layout) => groups[layout]);
  const all = [...single, ...groups.both];
  const singleMasks = new Set(single.map(({ mask }) => mask));
  const genuineDouble = groups.both.filter(({ mask }) => !singleMasks.has(mask));
  if (size === 4) return { groups, all, genuineDouble, distances: distances4(all), singleDistances: distances4(single) };

  // Every solution shorter than the floor splits into two sets of at most three taps each.
  const maxShort = minimum - 1;
  const shortMasks = [...new Set(all.map(({ mask }) => mask))];
  const lowLimit = Math.floor(maxShort / 2);
  const highLimit = maxShort - lowLimit;
  const low = smallSums(shortMasks, lowLimit);
  const high = lowLimit === highLimit ? low : smallSums(shortMasks, highLimit);
  return { groups, all, genuineDouble, hasShortRoute: (board) => {
    for (const mask of low) {
      if (high.has(board ^ mask)) return true;
    }
    return false;
  } };
}

function hasFlatAdvantage(board, size, target) {
  const flat = getMinimumMoveCount(board, size);
  return flat === null || flat >= target + 2;
}

function makeRandom(seed) {
  return (length) => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % length;
  };
}

function foldId(number) {
  return `fold-${String(number).padStart(2, "0")}`;
}

function makePuzzle(number, title, size, targetTaps, rows, moves) {
  const solution = [...moves].sort((a, b) => LAYOUTS.indexOf(a.layout) - LAYOUTS.indexOf(b.layout))
    .map(({ layout, index }) => [layout, index]);
  return { id: foldId(number), title, size, targetTaps, rows, solution };
}

function route4(mask, target, rules) {
  const double = rules.genuineDouble.find((action) => rules.distances[mask ^ Number(action.mask)] === target - 1);
  if (!double) return null;

  const moves = [double];
  let current = mask ^ Number(double.mask);
  while (current !== 0) {
    const step = rules.all.find((action) => rules.distances[current ^ Number(action.mask)] === rules.distances[current] - 1);
    moves.push(step);
    current ^= Number(step.mask);
  }
  return moves;
}

function build4Puzzles(rules, seen, random) {
  // Reserve both agreed boards before choosing their neighbors.
  for (const rows of BOARDS.values()) seen.add(canonicalBoard(rows));
  return Array.from({ length: 12 }, (_, index) => {
    const number = index + 13;
    const target = number <= 18 ? 4 : 5;
    if (BOARDS.has(number)) {
      const rows = BOARDS.get(number);
      const title = number === 13 ? "Quarter Fold" : "Final Crease";
      return makePuzzle(number, title, 4, target, rows, route4(Number(boardMask(boardBits(rows))), target, rules));
    }

    for (let attempt = 0; attempt < 10_000; attempt += 1) {
      const mask = random(rules.distances.length);
      if (rules.distances[mask] !== target) continue;
      if (target === 4 && rules.singleDistances[mask] !== -1 && rules.singleDistances[mask] <= target) continue;
      const rows = rowsFromMask(BigInt(mask), 4);
      const key = canonicalBoard(rows);
      if (seen.has(key) || !hasFlatAdvantage(boardBits(rows), 4, target)) continue;
      const route = route4(mask, target, rules);
      if (!route) continue;
      seen.add(key);
      return makePuzzle(number, `Crease ${number - 12}`, 4, target, rows, route);
    }
    throw new Error(`Could not find a distinct 4×4 board for puzzle ${number}.`);
  });
}

function sampleRoute(rules, layouts, target, random) {
  const choices = layouts.flatMap((layout) => rules.groups[layout]);
  const combined = rules.genuineDouble[random(rules.genuineDouble.length)];
  const moves = [combined];
  const usedMasks = new Set([combined.mask]);
  function add(options) {
    const available = options.filter(({ mask }) => !usedMasks.has(mask));
    const move = available[random(available.length)];
    moves.push(move);
    usedMasks.add(move.mask);
  }

  for (const layout of layouts) {
    if (layout !== "both") add(rules.groups[layout]);
  }
  while (moves.length < target) add(choices);
  return moves;
}

export { buildRules as buildFoldAuthoringRules, sampleRoute as sampleFoldRoute };

function buildLargerBand({ rules, size, target, layouts, seen, random }) {
  const candidates = [];
  for (let attempt = 0; attempt < 10_000 && candidates.length < 12; attempt += 1) {
    const moves = sampleRoute(rules, layouts, target, random);
    const board = moves.reduce((mask, move) => mask ^ move.mask, 0n);
    const rows = rowsFromMask(board, size);
    const key = canonicalBoard(rows);
    const bits = boardBits(rows);
    if (seen.has(key) || !hasFlatAdvantage(bits, size, target) || rules.hasShortRoute(board)) continue;
    const lit = bits.reduce((count, bit) => count + bit, 0);
    seen.add(key);
    candidates.push({ rows, moves, lit });
  }
  assert.equal(candidates.length, 12, `${size}×${size} target ${target} candidate count`);
  candidates.sort((a, b) => a.lit - b.lit);
  // Sample across the whole range of patterns rather than filling a band with one density.
  return candidates.filter((_, index) => index % 2 === 0);
}

export function generateFoldExpansion(legacy) {
  const random = makeRandom(0x6d2b79f5);
  const seen = new Set(legacy.map(({ initialBoard }) => canonicalBoard(rowsFromMask(boardMask(initialBoard), 4))));
  const puzzles = build4Puzzles(buildRules(4), seen, random);
  for (const { size, targets, minimum, title } of CHAPTERS) {
    const rules = buildRules(size, minimum);
    for (const [band, target] of targets.entries()) {
      const boards = buildLargerBand({ rules, size, target, layouts: ROUTE_LAYOUTS[band], seen, random });
      for (const [index, { rows, moves }] of boards.entries()) {
        puzzles.push(makePuzzle(puzzles.length + 13, `${title} ${band * 6 + index + 1}`, size, target, rows, moves));
      }
    }
  }
  return puzzles;
}

function verifyWitness(puzzle, board, rules, expectedLayouts) {
  const { id, solution, targetTaps } = puzzle;
  assert.equal(solution.length, targetTaps, `${id} witness length`);
  const usedMasks = new Set();
  const usedLayouts = new Set();
  let genuineDoubleTap = false;
  let replay = board;
  for (const [layout, index] of solution) {
    const action = rules.groups[layout]?.[index];
    assert.ok(action, `${id} witness action`);
    assert.ok(!usedMasks.has(action.mask), `${id} repeated tap effect`);
    usedMasks.add(action.mask);
    usedLayouts.add(layout);
    genuineDoubleTap ||= layout === "both" && rules.genuineDouble.includes(action);
    replay = toggleStack(replay, index, layout);
  }
  if (expectedLayouts) assert.deepEqual(usedLayouts, new Set(expectedLayouts), `${id} route layouts`);
  assert.ok(genuineDoubleTap, `${id} double tap effect`);
  assert.ok(replay.every((light) => light === 0), `${id} witness solve`);
}

export function verifyFoldExpansion(puzzles, legacy) {
  assert.equal(legacy.length, 12);
  assert.equal(puzzles.length, 108);
  const seen = new Set(legacy.map(({ initialBoard }) => canonicalBoard(rowsFromMask(boardMask(initialBoard), 4))));
  const rulesBySize = new Map([[4, buildRules(4)]]);
  for (const [index, puzzle] of puzzles.entries()) {
    const number = index + 13;
    const chapter = CHAPTERS[Math.floor((index - 12) / 24)];
    const size = chapter?.size ?? 4;
    const band = Math.floor(((number - 1) % 24) / 6);
    const target = chapter ? chapter.targets[band] : number <= 18 ? 4 : 5;
    assert.equal(puzzle.id, foldId(number));
    assert.equal(puzzle.size, size, `${puzzle.id} size`);
    assert.equal(puzzle.targetTaps, target, `${puzzle.id} target`);

    const rows = puzzle.rows.split("/");
    assert.equal(rows.length, size, `${puzzle.id} rows`);
    assert.ok(rows.every((row) => row.length === size && /^[01]+$/.test(row)), `${puzzle.id} row contents`);
    const key = canonicalBoard(puzzle.rows);
    assert.ok(!seen.has(key), `${puzzle.id} mirrors a previous board`);
    seen.add(key);
    const board = boardBits(puzzle.rows);
    const mask = boardMask(board);
    assert.ok(mask !== 0n, `${puzzle.id} starts dark`);
    assert.ok(hasFlatAdvantage(board, size, target), `${puzzle.id} flat advantage`);

    if (!rulesBySize.has(size)) rulesBySize.set(size, buildRules(size, chapter.minimum));
    const rules = rulesBySize.get(size);
    verifyWitness(puzzle, board, rules, chapter ? ROUTE_LAYOUTS[band] : null);
    if (size === 4) {
      const flatAndSingles = rules.singleDistances[Number(mask)];
      assert.equal(rules.distances[Number(mask)], target, `${puzzle.id} exact folded target`);
      if (number <= 18 || number === 24) {
        assert.ok(flatAndSingles === -1 || flatAndSingles > target, `${puzzle.id} requires double at target`);
      }
      if (BOARDS.has(number)) {
        assert.equal(puzzle.rows, BOARDS.get(number));
        assert.equal(flatAndSingles, target + 1, `${puzzle.id} single-fold target`);
      }
    } else {
      assert.ok(!rules.hasShortRoute(mask), `${puzzle.id} minimum difficulty floor`);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { PUZZLES } = await import("../src/foldGame.js");
  const { FOLD_EXPANSION } = await import("../src/foldExpansion.js");
  const legacy = PUZZLES.slice(0, 12);
  if (process.argv[2] === "--write") {
    const puzzles = generateFoldExpansion(legacy);
    verifyFoldExpansion(puzzles, legacy);
    const entries = puzzles.map((puzzle) => `  ${JSON.stringify(puzzle)},`).join("\n");
    const contents = `// Generated by scripts/authorFoldExpansion.mjs. Published puzzle IDs and boards are stable.\nexport const FOLD_EXPANSION = [\n${entries}\n];\n`;
    writeFileSync(new URL("../src/foldExpansion.js", import.meta.url), contents);
  } else {
    verifyFoldExpansion(FOLD_EXPANSION, legacy);
  }
  console.log("Verified 108 Fold the Night expansion puzzles.");
}
