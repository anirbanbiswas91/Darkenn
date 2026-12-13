import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { HALF_LIGHT_CAMPAIGN } from "../src/foldGame.js";
import { FULL_LIGHT_CAMPAIGN } from "../src/fullLightCampaign.js";
import { applySolution, getMinimumMoveCount } from "../src/solver.js";
import { evaluateChaseResistance } from "../src/strategyResistance.js";
import { actionGroups, distances4 } from "./authorFoldExpansion.mjs";
import {
  createHalfLightRankedBoardFinder, evaluateHalfLightRankedBoard, getHalfLightRank, halfLightBoardKey,
  halfLightRankedPolicy, rankHalfLightFourCatalogue,
} from "./halfLightRankedCore.mjs";

const FULL = "full-light";
const HALF = "half-light";
const VERSIONS = {
  [FULL]: ["daily-v3", "daily-score-v3"],
  [HALF]: ["half-light-daily-v1", "half-light-daily-score-v1"],
};
const BRACKETS = [[FULL, 4], [FULL, 5], [FULL, 6], [FULL, 7], [HALF, 4], [HALF, 5], [HALF, 6], [HALF, 7], [HALF, 8]];
const FULL_SOURCE_RANGE = { 5: [6, 9], 6: [9, 14], 7: [12, 18] };
const DAY = 86_400_000;
const ROOT = realpathSync(new URL("..", import.meta.url));
let four;

function dateStart(date) {
  const start = Date.parse(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== date) {
    throw new RangeError("Use a valid UTC date in YYYY-MM-DD format.");
  }
  return start;
}

function randomFor(secret, ...identity) {
  let seed = createHmac("sha256", secret).update(JSON.stringify(identity)).digest().readUInt32LE() || 1;
  return (limit) => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % limit;
  };
}

function commitment(board) {
  return createHash("sha256").update(board.join("")).digest("hex");
}

export function getFullLightFourCatalogue() {
  if (four) return four;
  const distances = distances4(actionGroups(4).none);
  const accepted = [];
  for (let mask = 1; mask < distances.length; mask++) {
    if (distances[mask] < 3) continue;
    const board = Array.from({ length: 16 }, (_, cell) => (mask >> cell) & 1);
    const result = evaluateChaseResistance(board, 4);
    if (result.eligible) accepted.push({ board, par: result.par, key: halfLightBoardKey(board, 4), result });
  }
  assert.equal(accepted.length, 32);
  assert.equal(new Set(accepted.map(({ key }) => key)).size, 9);
  four = accepted;
  return four;
}

function shuffle(values, random) {
  const list = [...values];
  for (let index = list.length - 1; index > 0; index--) {
    const other = random(index + 1);
    [list[index], list[other]] = [list[other], list[index]];
  }
  return list;
}

function fourCycle(secret, cycle, previousKey) {
  const random = randomFor(secret, FULL, 4, "rotation", cycle);
  const remaining = Map.groupBy(shuffle(getFullLightFourCatalogue(), random), ({ key }) => key);
  const ordered = [];
  while (remaining.size) {
    const options = [...remaining.values()].sort((a, b) => b.length - a.length);
    const selected = options.find(([{ key }]) => key !== previousKey) ?? options[0];
    const candidate = selected.pop();
    ordered.push(candidate);
    previousKey = candidate.key;
    if (!selected.length) remaining.delete(previousKey);
  }
  return ordered;
}

function flatBoard(size, count, random) {
  const moves = shuffle(Array.from({ length: size * size }, (_, index) => index), random).slice(0, count);
  return applySolution(Array(size * size).fill(0), moves, size);
}

function drawFull(size, random, blocked, maxDraws = 512) {
  const [lower, upper] = FULL_SOURCE_RANGE[size];
  for (let draw = 0; draw < maxDraws; draw++) {
    const board = flatBoard(size, lower + random(upper - lower + 1), random);
    const key = halfLightBoardKey(board, size);
    if (blocked.has(key)) continue;
    const result = evaluateChaseResistance(board, size);
    if (result.eligible) return { board, par: result.par, key, result, source: "generated" };
  }
  return null;
}

function drawPractice(ruleset, size, random, blocked) {
  const folded = ruleset === HALF ? Object.values(actionGroups(size)).flat() : null;
  for (let draw = 0; draw < 4096; draw++) {
    const count = 2 + random(Math.floor(size * size / 2));
    const mask = folded && shuffle(folded, random).slice(0, count).reduce((bits, action) => bits ^ action.mask, 0n);
    const board = folded ? Array.from({ length: size * size }, (_, cell) => Number((mask >> BigInt(cell)) & 1n))
      : flatBoard(size, count, random);
    if (!board.includes(1)) continue;
    const key = halfLightBoardKey(board, size);
    if (blocked.has(key)) continue;
    blocked.add(key);
    return board;
  }
  throw new Error(`No separate Practice board for ${ruleset} ${size}×${size}.`);
}

export function campaignKeys() {
  return new Set([...FULL_LIGHT_CAMPAIGN, ...HALF_LIGHT_CAMPAIGN]
    .map(({ size, initialBoard }) => halfLightBoardKey(initialBoard, size)));
}

function makeStrictFallbacks(secret, blocked) {
  const full = new Map();
  const half = new Map();
  for (const size of [5, 6, 7]) {
    const options = [];
    for (let slot = 0; slot < 6; slot++) {
      const candidate = drawFull(size, randomFor(secret, FULL, size, "fallback", slot), blocked, 4096);
      assert.ok(candidate, `Missing strict Full Light ${size}×${size} fallback.`);
      options.push({ ...candidate, source: "fallback" });
      blocked.add(candidate.key);
    }
    full.set(size, options);
  }
  for (const [date, size] of [["2000-01-01", 4], ["2000-01-02", 4], ["2000-01-03", 4], ["2000-01-04", 4],
    ...[5, 6, 7, 8].map((grid) => ["2000-01-01", grid])]) {
    const target = halfLightRankedPolicy(date, size);
    const finder = createHalfLightRankedBoardFinder({ random: randomFor(secret, HALF, size, "fallback", target.par, target.requireDouble) });
    const options = [];
    for (let slot = 0; slot < 6; slot++) {
      const candidate = finder({ date, gridSize: size, reservedKeys: blocked });
      assert.ok(candidate, `Missing strict Half Light ${size}×${size} fallback.`);
      options.push(candidate);
      blocked.add(candidate.key);
    }
    half.set(`${size}:${target.par}:${target.requireDouble}`, options);
  }
  return { full, half };
}

export function generateLaunchDaily({ start, days, secret, maxDraws = 512, history = [] }) {
  if (!Number.isInteger(days) || days < 1 || !Number.isInteger(maxDraws) || maxDraws < 0) throw new RangeError("Invalid schedule duration or draw limit.");
  if (!Buffer.isBuffer(secret) || secret.length < 32) throw new RangeError("Schedule needs at least 32 private seed bytes.");
  const startMs = dateStart(start);
  const campaign = campaignKeys();
  const catalogueKeys = new Set(getFullLightFourCatalogue().map(({ key }) => key));
  assert.ok([...catalogueKeys].every((key) => !campaign.has(key)), "Full Light 4×4 catalogue overlaps Casual.");
  const used = new Set([...campaign, ...catalogueKeys]);
  const installedDays = history.length / BRACKETS.length;
  if (history.length) {
    assert.ok(Number.isInteger(installedDays) && installedDays <= days, "History must be a prefix of the requested schedule.");
    verifyLaunchDaily(history, start, installedDays);
    for (const row of history) {
      used.add(halfLightBoardKey(row.board, row.grid_size));
      used.add(halfLightBoardKey(row.practice_board, row.grid_size));
    }
  }
  const blocked = new Set(used);
  const fallbacks = makeStrictFallbacks(secret, blocked);
  const rows = [...history];
  let rotation = [];
  let previousKey;
  for (let offset = 0; offset < days; offset++) {
    const date = new Date(startMs + offset * DAY).toISOString().slice(0, 10);
    if (offset % 32 === 0) rotation = fourCycle(secret, offset / 32, previousKey);
    if (offset < installedDays) {
      const entry = rotation[offset % 32];
      assert.equal(commitment(history[offset * BRACKETS.length].board), commitment(entry.board), "Seed does not match the committed rotation.");
      previousKey = entry.key;
      continue;
    }
    for (const [ruleset, size] of BRACKETS) {
      const random = randomFor(secret, ruleset, date, size, "ranked");
      let candidate;
      if (ruleset === FULL && size === 4) {
        candidate = { ...rotation[offset % 32], source: "catalogue" };
        previousKey = candidate.key;
      } else if (ruleset === FULL) {
        candidate = drawFull(size, random, blocked, maxDraws) ?? fallbacks.full.get(size).find(({ key }) => !used.has(key));
      } else {
        const target = halfLightRankedPolicy(date, size);
        const available = fallbacks.half.get(`${size}:${target.par}:${target.requireDouble}`);
        candidate = createHalfLightRankedBoardFinder({ random, maxDraws })({ date, gridSize: size, reservedKeys: blocked });
        if (!candidate) candidate = createHalfLightRankedBoardFinder({ maxDraws: 0, fallbacks: available })(
          { date, gridSize: size, reservedKeys: used },
        );
      }
      assert.ok(candidate, `No qualified ${ruleset} ${size}×${size} board on ${date}.`);
      used.add(candidate.key);
      blocked.add(candidate.key);
      const [generator_version, scoring_version] = VERSIONS[ruleset];
      rows.push({
        puzzle_date: date, ruleset, grid_size: size, generator_version, scoring_version,
        policy_version: generator_version, catalogue_version: "launch-v1",
        selection_source: candidate.source, par: candidate.par, board: candidate.board,
        metrics: ruleset === FULL
          ? { bestChaseMoves: candidate.result.bestChaseMoves, allSinglePassFail: candidate.result.allSinglePassFail }
          : { flatPar: candidate.flatPar, requiresDouble: candidate.requiresDouble,
            chase: candidate.resistance.classification, bestChaseMoves: candidate.resistance.best?.moves ?? null,
            solution: candidate.solution },
      });
    }
  }
  for (const row of rows.slice(history.length)) {
    const { ruleset, puzzle_date: date, grid_size: size } = row;
    row.practice_board = drawPractice(ruleset, size, randomFor(secret, ruleset, date, size, "practice"), blocked);
  }
  return rows;
}

export function verifyLaunchDaily(rows, start, days) {
  const startMs = dateStart(start);
  const used = campaignKeys();
  const publicKeys = new Set(used);
  const fourKeys = new Set(getFullLightFourCatalogue().map(({ key }) => key));
  const practice = new Set();
  const fourBoards = new Set();
  const launchCounts = { catalogue: 0, generated: 0, fallback: 0 };
  let priorFourKey;
  assert.equal(rows.length, days * BRACKETS.length);
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const [ruleset, size] = BRACKETS[index % BRACKETS.length];
    const offset = Math.floor(index / BRACKETS.length);
    const date = new Date(startMs + offset * DAY).toISOString().slice(0, 10);
    assert.deepEqual([row.puzzle_date, row.ruleset, row.grid_size], [date, ruleset, size]);
    assert.deepEqual([row.generator_version, row.scoring_version], VERSIONS[ruleset]);
    const key = halfLightBoardKey(row.board, size);
    assert.ok(!publicKeys.has(key), `Ranked board overlaps Casual on ${date}.`);
    if (ruleset === FULL && size === 4) {
      if (offset % 32 === 0) fourBoards.clear();
      const hash = commitment(row.board);
      assert.ok(!fourBoards.has(hash) && key !== priorFourKey, `Repeated Full Light 4×4 on ${date}.`);
      fourBoards.add(hash);
      priorFourKey = key;
    } else {
      assert.ok(!used.has(key) && !fourKeys.has(key), `Repeated ranked ${ruleset} ${size}×${size} on ${date}.`);
    }
    used.add(key);
    const result = ruleset === FULL ? evaluateChaseResistance(row.board, size)
      : evaluateHalfLightRankedBoard(row.board, { date, gridSize: size, witness: row.metrics.solution });
    assert.ok(result.eligible && result.par === row.par, `Failed policy on ${ruleset} ${size}×${size} ${date}.`);
    const practiceKey = halfLightBoardKey(row.practice_board, size);
    assert.ok(row.practice_board.includes(1) && !practice.has(practiceKey), `Invalid or repeated Practice on ${date}.`);
    if (ruleset === FULL) assert.ok(getMinimumMoveCount(row.practice_board, size) > 0);
    else if (size === 4) {
      const practiceMask = row.practice_board.reduce((mask, bit, cell) => mask | (bit << cell), 0);
      assert.ok(rankHalfLightFourCatalogue().all[practiceMask] > 0);
    } else assert.equal(getHalfLightRank(size), size * size);
    practice.add(practiceKey);
    assert.ok(Object.hasOwn(launchCounts, row.selection_source));
    launchCounts[row.selection_source]++;
  }
  assert.ok([...practice].every((key) => !used.has(key) && !fourKeys.has(key)), "Practice overlaps a public or ranked board.");
  return launchCounts;
}

function privatePath(path) {
  if (!path || !isAbsolute(path)) throw new Error("Use an absolute path outside the repository for the private seed and schedule.");
  const dir = realpathSync(dirname(path));
  const checked = existsSync(path) ? realpathSync(path) : resolve(dir, relative(dirname(path), path));
  const toRoot = relative(ROOT, checked);
  if (!toRoot || (!isAbsolute(toRoot) && toRoot.split(/[\\/]/)[0] !== "..")) {
    throw new Error("Keep private schedule files outside the repository.");
  }
  return checked;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    start: { type: "string" }, days: { type: "string", default: "365" }, shadow: { type: "boolean" },
    seed: { type: "string" }, out: { type: "string" }, verify: { type: "string" }, history: { type: "string" },
  } });
  const began = performance.now();
  const days = Number(values.days);
  let rows;
  if (values.verify) {
    const bundle = JSON.parse(readFileSync(privatePath(values.verify), "utf8"));
    assert.deepEqual(bundle.campaignKeys, [...campaignKeys()].sort());
    rows = bundle.rows;
  }
  else if (values.shadow) rows = generateLaunchDaily({ start: values.start, days, secret: randomBytes(32) });
  else {
    const secret = readFileSync(privatePath(values.seed));
    const history = values.history ? JSON.parse(readFileSync(privatePath(values.history), "utf8")).rows : [];
    rows = generateLaunchDaily({ start: values.start, days, secret, history });
  }
  const sources = verifyLaunchDaily(rows, values.start, days);
  if (values.out && !values.verify && !values.shadow) {
    writeFileSync(privatePath(values.out), JSON.stringify({ campaignKeys: [...campaignKeys()].sort(), rows }), { flag: "wx" });
  }
  else if (values.out || (!values.verify && !values.shadow)) throw new Error("Use --shadow, --verify, or provide both --seed and --out.");
  console.log(JSON.stringify({ days, ranked: rows.length, practice: rows.length, sources, milliseconds: Math.round(performance.now() - began) }));
}
