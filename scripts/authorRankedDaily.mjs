import { randomInt } from "node:crypto";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createEmptyBoard, toggleCellAndNeighbours } from "../src/board.js";
import { DIFFICULTY_CONFIG } from "../src/config.js";
import {
  getDailyMinMoveBand,
  getDailySourceMoveTarget,
  isMinMovesInBand,
} from "../src/dailyDifficulty.js";
import { generateDailyPuzzle } from "../src/dailyPuzzleGenerator.js";
import { PUZZLES } from "../src/foldGame.js";
import { toggleStack } from "../src/foldGeometry.js";
import { getMinimumMoveCount } from "../src/solver.js";
import {
  actionGroups, boardMask, buildFoldAuthoringRules, canonicalBoard, distances4, sampleFoldRoute,
} from "./authorFoldExpansion.mjs";

// Indexed by UTC day of week, with Sunday first.
const FULL_LIGHT_BY_DAY = [
  [6, "hard"], [4, "medium"], [5, "medium"], [4, "hard"],
  [6, "medium"], [5, "hard"], [7, "medium"],
];
const HALF_LIGHT_PAR_BY_DAY = [5, 3, 4, 4, 3, 4, 4];
const LARGE_HALF_LIGHT_BRACKETS = [
  { ruleset: "half-light", size: 5, difficulty: "medium", par: 5 },
  { ruleset: "half-light", size: 6, difficulty: "medium", par: 5 },
  { ruleset: "half-light", size: 7, difficulty: "hard", par: 6 },
  { ruleset: "half-light", size: 8, difficulty: "hard", par: 7 },
];
const FOLD_LAYOUTS = ["none", "vertical", "horizontal", "both"];
const DAYS_AHEAD = 90;
const DAY_MS = 86_400_000;
const MAX_DRAWS = 4096;
const HALF_LIGHT_SIZE = 4;
const WORKTREE = realpathSync(fileURLToPath(new URL("..", import.meta.url)));

let halfLightPool;
const largeHalfLightProofs = new Map();

function parseDate(date) {
  const day = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
    throw new Error("Use a valid UTC date in YYYY-MM-DD format.");
  }
  return day;
}

function getScheduleBrackets(date) {
  const weekday = parseDate(date).getUTCDay();
  const [size, difficulty] = FULL_LIGHT_BY_DAY[weekday];
  const halfPar = HALF_LIGHT_PAR_BY_DAY[weekday];
  return [
    { ruleset: "full-light", size, difficulty },
    { ruleset: "half-light", size: HALF_LIGHT_SIZE, difficulty: halfPar === 5 ? "hard" : "medium", par: halfPar, double: weekday === 6 },
    ...LARGE_HALF_LIGHT_BRACKETS,
  ];
}

function bracketKey(ruleset, size) {
  return ruleset === "half-light" ? `${ruleset}:${size}` : ruleset;
}

function scheduleKey(date, ruleset, size) {
  return `${date}|${ruleset}|${size}`;
}

export function canonicalRankedBoard(board, size) {
  if (!Number.isInteger(size) || size < 4 || size > 8 || !Array.isArray(board) || board.length !== size * size ||
    !board.every((cell) => cell === 0 || cell === 1) || !board.includes(1)) {
    throw new Error("Ranked Daily board must be a valid unsolved binary grid.");
  }
  const rows = Array.from({ length: size }, (_, row) => board.slice(row * size, (row + 1) * size).join(""));
  return `${size}:${canonicalBoard(rows.join("/")).replaceAll("/", "")}`;
}

function bitsFromMask(mask, size) {
  return Array.from({ length: size * size }, (_, cell) => Number((mask >> BigInt(cell)) & 1n));
}

function getHalfLightPool() {
  if (halfLightPool) return halfLightPool;

  // Folds cost zero and can reach every allowed layout. BFS over distinct
  // tap effects therefore certifies the minimum, including a final free unfold.
  const { none, vertical, horizontal, both } = actionGroups(HALF_LIGHT_SIZE);
  const singleActions = [...none, ...vertical, ...horizontal];
  const flat = distances4(none);
  const singles = distances4(singleActions);
  const all = distances4([...singleActions, ...both]);
  const candidates = [];

  for (let mask = 1; mask < all.length; mask += 1) {
    const par = all[mask];
    if (flat[mask] !== -1 || par < 3 || par > 5) continue;
    const board = bitsFromMask(BigInt(mask), HALF_LIGHT_SIZE);
    candidates.push({ board, par, double: singles[mask] !== par, key: canonicalRankedBoard(board, HALF_LIGHT_SIZE) });
  }
  halfLightPool = { candidates, flat, singles, all };
  return halfLightPool;
}

function drawSmallHalfLight(bracket, usedKeys, random) {
  const options = getHalfLightPool().candidates.filter((board) =>
    board.par === bracket.par && board.double === bracket.double && !usedKeys.has(board.key));
  return options.length ? options[random(options.length)] : null;
}

function indexTapRoutes(actions, limit) {
  const routes = new Map([[0n, []]]);
  const choices = [...new Map(actions.map((action) => [action.mask, action])).values()];
  const route = [];
  function indexMore(start, mask) {
    if (route.length === limit) return;
    for (let index = start; index < choices.length; index += 1) {
      const action = choices[index];
      const next = mask ^ action.mask;
      route.push(action);
      const existing = routes.get(next);
      if (!existing || existing.length > route.length) routes.set(next, [...route]);
      indexMore(index + 1, next);
      route.pop();
    }
  }
  indexMore(0, 0n);
  return routes;
}

function getLargeHalfLightProof({ size, par }) {
  if (!largeHalfLightProofs.has(size)) {
    largeHalfLightProofs.set(size, { rules: buildFoldAuthoringRules(size, par), certified: new Set() });
  }
  return largeHalfLightProofs.get(size);
}

function findLargeHalfLightRoute(mask, par, proof) {
  const { rules } = proof;
  // A saved board has no stored witness. Search the two short halves, trying a
  // double-only tap first when seven taps need a 1 + 3 + 3 split.
  const right = proof.right ??= indexTapRoutes(rules.all, 3);
  const left = par === 5 ? (proof.left ??= indexTapRoutes(rules.all, 2)) : right;
  function findHalves(remainder) {
    for (const [leftMask, leftRoute] of left) {
      const rightRoute = right.get(remainder ^ leftMask);
      if (rightRoute) return [...leftRoute, ...rightRoute];
    }
    return null;
  }
  if (par < 7) return findHalves(mask);
  for (const leading of [...rules.genuineDouble, ...rules.all]) {
    const rest = findHalves(mask ^ leading.mask);
    if (rest) return [leading, ...rest];
  }
  return null;
}

function verifyLargeHalfLightPar(board, bracket, witness = null) {
  const { size, par } = bracket;
  const mask = boardMask(board);
  const proof = getLargeHalfLightProof(bracket);
  if (proof.certified.has(mask)) return true;
  if (proof.rules.hasShortRoute(mask)) return false;
  const route = witness ?? findLargeHalfLightRoute(mask, par, proof);
  if (route?.length !== par) return false;
  // Replay through the game engine. Changing layouts and returning flat cost no taps.
  if (route.reduce((lights, { index, layout }) => toggleStack(lights, index, layout), board).some(Boolean)) return false;
  proof.certified.add(mask);
  return true;
}

function hasFlatAdvantage(board, size, par) {
  const flat = getMinimumMoveCount(board, size);
  return flat === null || flat >= par + 2;
}

function drawLargeHalfLight(bracket, usedKeys, random) {
  const { size, par } = bracket;
  const { rules } = getLargeHalfLightProof(bracket);
  for (let draw = 0; draw < MAX_DRAWS; draw += 1) {
    const witness = sampleFoldRoute(rules, FOLD_LAYOUTS, par, random);
    const mask = witness.reduce((board, { mask: tap }) => board ^ tap, 0n);
    if (mask === 0n) continue;
    const board = bitsFromMask(mask, size);
    const key = canonicalRankedBoard(board, size);
    if (usedKeys.has(key) || !hasFlatAdvantage(board, size, par)) continue;
    if (verifyLargeHalfLightPar(board, bracket, witness)) return { board, key, par };
  }
  return null;
}

function drawFullLight({ size, difficulty, par: fixedPar }, usedKeys, random) {
  const tapCount = getDailySourceMoveTarget(size, difficulty);
  const band = getDailyMinMoveBand(size, difficulty);
  const cellCount = size * size;
  for (let draw = 0; draw < MAX_DRAWS; draw += 1) {
    let board = createEmptyBoard(size);
    const cells = Array.from({ length: cellCount }, (_, cell) => cell);
    for (let tap = 0; tap < tapCount; tap += 1) {
      const selection = tap + random(cellCount - tap);
      [cells[tap], cells[selection]] = [cells[selection], cells[tap]];
      board = toggleCellAndNeighbours(board, cells[tap], size);
    }
    const par = getMinimumMoveCount(board, size);
    if (!isMinMovesInBand(par, band) || (fixedPar !== undefined && par !== fixedPar)) continue;
    const key = canonicalRankedBoard(board, size);
    if (!usedKeys.has(key)) return { board, par, key };
  }
  return null;
}

function drawBoard(date, bracket, usedKeys, random) {
  let draw = drawFullLight;
  if (bracket.ruleset === "half-light") draw = bracket.size === HALF_LIGHT_SIZE ? drawSmallHalfLight : drawLargeHalfLight;
  const candidate = draw(bracket, usedKeys, random);
  if (!candidate) throw new Error(`No distinct board for ${scheduleKey(date, bracket.ruleset, bracket.size)}.`);
  usedKeys.add(candidate.key);
  return { ...candidate, board: [...candidate.board] };
}

function loadKnownKeys(legacy) {
  const keys = new Set(PUZZLES.map(({ initialBoard, size }) => canonicalRankedBoard(initialBoard, size)));
  for (const { puzzle_key, grid_size, difficulty, generator_version } of legacy) {
    parseDate(puzzle_key);
    const { board } = generateDailyPuzzle(puzzle_key, grid_size, difficulty, DIFFICULTY_CONFIG, generator_version);
    keys.add(canonicalRankedBoard(board, grid_size));
  }
  return keys;
}

function verifyScheduleRows(rows, usedKeys) {
  const identities = new Set();
  for (const row of rows) {
    const { puzzle_date: date, ruleset, grid_size: size, difficulty, par, board, canonical_key, practice_board } = row;
    const identity = scheduleKey(date, ruleset, size);
    const bracket = getScheduleBrackets(date).find((candidate) => candidate.ruleset === ruleset && candidate.size === size);
    if (identities.has(identity)) throw new Error(`Duplicate Daily identity ${identity}.`);
    identities.add(identity);
    if (!bracket || bracket.difficulty !== difficulty) {
      throw new Error(`Unexpected bracket for ${identity}.`);
    }

    for (const [kind, lights] of [["ranked", board], ["practice", practice_board]]) {
      const key = canonicalRankedBoard(lights, size);
      if (usedKeys.has(key)) throw new Error(`Repeated ${kind} board for ${identity}.`);
      usedKeys.add(key);
      if (kind === "ranked" && key !== canonical_key) throw new Error(`Incorrect canonical key for ${identity}.`);
      if (ruleset === "full-light") {
        if (getMinimumMoveCount(lights, size) !== par) throw new Error(`Unverified ${kind} par for ${identity}.`);
        if (!isMinMovesInBand(par, getDailyMinMoveBand(size, difficulty))) {
          throw new Error(`Full Light par is outside its bracket for ${identity}.`);
        }
      } else if (size === HALF_LIGHT_SIZE) {
        const mask = Number(boardMask(lights));
        const { all, flat, singles } = getHalfLightPool();
        if (all[mask] !== par) throw new Error(`Unverified ${kind} par for ${identity}.`);
        if (flat[mask] !== -1 || par !== bracket.par || (kind === "ranked" && bracket.double && singles[mask] === par)) {
          throw new Error(`Half Light fold requirement failed for ${identity}.`);
        }
      } else {
        if (par !== bracket.par || !verifyLargeHalfLightPar(lights, bracket)) {
          throw new Error(`Unverified ${kind} par for ${identity}.`);
        }
        if (!hasFlatAdvantage(lights, size, par)) throw new Error(`Half Light fold requirement failed for ${identity}.`);
      }
    }
  }
}

export function verifyRankedSchedule(rows, { legacy = [] } = {}) {
  verifyScheduleRows(rows, loadKnownKeys(legacy));
}

export function getRankedScheduleCoverage(rows, start) {
  const first = parseDate(start).getTime();
  const scheduled = new Set(rows.map(({ ruleset, puzzle_date, grid_size }) => scheduleKey(puzzle_date, ruleset, grid_size)));
  return Object.fromEntries(getScheduleBrackets(start).map(({ ruleset, size }) => {
    let days = 0;
    while (true) {
      const day = new Date(first + DAY_MS * days);
      const gridSize = ruleset === "full-light" ? FULL_LIGHT_BY_DAY[day.getUTCDay()][0] : size;
      if (!scheduled.has(scheduleKey(day.toISOString().slice(0, 10), ruleset, gridSize))) {
        return [bracketKey(ruleset, size), days];
      }
      days += 1;
    }
  }));
}

export function generateRankedSchedule(start, { days = DAYS_AHEAD, history = [], legacy = [], random = randomInt } = {}) {
  if (!Number.isInteger(days) || days < 1 || days > DAYS_AHEAD) throw new Error("Choose between 1 and 90 days.");
  const first = parseDate(start).getTime();
  const usedKeys = loadKnownKeys(legacy);
  verifyScheduleRows(history, usedKeys);
  const rows = [];
  const scheduled = new Set(history.map(({ puzzle_date, ruleset, grid_size }) => scheduleKey(puzzle_date, ruleset, grid_size)));
  for (let offset = 0; offset < days; offset += 1) {
    const date = new Date(first + DAY_MS * offset).toISOString().slice(0, 10);
    for (const bracket of getScheduleBrackets(date)) {
      if (scheduled.has(scheduleKey(date, bracket.ruleset, bracket.size))) continue;
      const { board, par, key } = drawBoard(date, bracket, usedKeys, random);
      rows.push({
        puzzle_date: date,
        ruleset: bracket.ruleset,
        grid_size: bracket.size,
        difficulty: bracket.difficulty,
        par,
        board,
        canonical_key: key,
      });
    }
  }

  // Reserve the whole ranked schedule before choosing practice so practice today
  // cannot reveal a board that is still upcoming later in the batch.
  for (const row of rows) {
    const bracket = { ruleset: row.ruleset, size: row.grid_size, difficulty: row.difficulty, par: row.par, double: false };
    row.practice_board = drawBoard(row.puzzle_date, bracket, usedKeys, random).board;
  }
  verifyRankedSchedule([...history, ...rows], { legacy });
  return rows;
}

function formatSql(rows) {
  const values = rows.map(({ puzzle_date, ruleset, grid_size, difficulty, par, board, canonical_key, practice_board }) =>
    `  ('${puzzle_date}', '${ruleset}', ${grid_size}, '${difficulty}', ${par}, '${JSON.stringify(board)}'::jsonb, '${canonical_key}', '${JSON.stringify(practice_board)}'::jsonb)`);
  return [
    "-- Private ranked schedule. Keep outside the repository and public asset paths.",
    "begin;",
    "insert into private.daily_ranked_challenges",
    "  (puzzle_date, ruleset, grid_size, difficulty, par, board, canonical_key, practice_board)",
    "values",
    `${values.join(",\n")};`,
    "commit;",
    "",
  ].join("\n");
}

function privateOutputPath(path) {
  if (!isAbsolute(path)) throw new Error("Use an absolute private output path outside the repository.");
  const target = resolve(realpathSync(dirname(path)), basename(path));
  const fromRoot = relative(WORKTREE, target);
  if (!isAbsolute(fromRoot) && fromRoot !== ".." && !fromRoot.startsWith(`..${sep}`)) {
    throw new Error("The ranked schedule cannot be written inside the repository.");
  }
  return target;
}

function readRows(file) {
  const rows = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(rows)) throw new Error("History must be a JSON array exported from the database.");
  return rows;
}

function main() {
  const { values } = parseArgs({ options: {
    start: { type: "string" },
    days: { type: "string" },
    history: { type: "string" },
    "legacy-history": { type: "string" },
    out: { type: "string" },
    verify: { type: "string" },
    from: { type: "string" },
    "minimum-days": { type: "string" },
  } });
  const legacy = values["legacy-history"] ? readRows(values["legacy-history"]) : [];
  if (values.verify) {
    const rows = readRows(values.verify);
    verifyRankedSchedule(rows, { legacy });
    console.log(`Verified ${rows.length} private Daily puzzles.`);
    if (values.from || values["minimum-days"]) {
      const minimum = Number(values["minimum-days"] ?? 14);
      if (!Number.isSafeInteger(minimum) || minimum < 1) throw new Error("Minimum days must be a positive integer.");
      const start = values.from ?? new Date().toISOString().slice(0, 10);
      const coverage = getRankedScheduleCoverage(rows, start);
      const lengths = Object.entries(coverage).map(([bracket, days]) => `${bracket} ${days} days`);
      console.log(`Schedule from ${start}: ${lengths.join(", ")}.`);
      if (Object.values(coverage).some((days) => days < minimum)) {
        throw new Error(`Ranked Daily needs at least ${minimum} consecutive scheduled days per bracket.`);
      }
    }
    return;
  }
  if (!values.start || !values.history || !values.out) {
    throw new Error("Use --start YYYY-MM-DD --history FILE --out ABSOLUTE_FILE [--days 1-90] or --verify FILE [--from YYYY-MM-DD] [--minimum-days N]. Both support --legacy-history FILE.");
  }
  const output = privateOutputPath(values.out);
  const rows = generateRankedSchedule(values.start, {
    days: values.days ? Number(values.days) : DAYS_AHEAD,
    history: readRows(values.history),
    legacy,
  });
  if (rows.length === 0) {
    console.log("All requested Daily brackets are already scheduled.");
    return;
  }
  writeFileSync(output, formatSql(rows), { flag: "wx", mode: 0o600 });
  console.log(`Verified ${rows.length} private Daily puzzles and wrote the requested SQL file.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
