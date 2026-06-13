import {
  createEmptyBoard,
  isBoardSolved,
  toggleCellAndNeighbours,
} from "./board.js";
import {
  getBandDistance,
  getDailyCalibrationAttemptLimit,
  getDailyMinMoveBand,
  getDailySourceMoveTarget,
  getPuzzleHardness,
  isMinMovesInBand,
} from "./dailyDifficulty.js";
import { getPuzzleMoveCount } from "./puzzleGenerator.js";

export const DAILY_GENERATOR_V1 = "daily-v1";
export const DAILY_GENERATOR_VERSION = "daily-v2";

// Canonical identity shared by diagnostics, fixtures, storage, and the future
// server port. It is intentionally separate from daily-v1's legacy seed input.
export function serializeDailyIdentity({
  puzzleKey,
  gridSize,
  difficulty,
  generatorVersion = DAILY_GENERATOR_VERSION,
}) {
  return [
    "daily",
    String(puzzleKey),
    Number(gridSize),
    String(difficulty),
    String(generatorVersion),
  ].join("|");
}

export function getDailySeedInput({
  puzzleKey,
  gridSize,
  difficulty,
  generatorVersion = DAILY_GENERATOR_V1,
  attemptIndex = null,
}) {
  const fields = [
    `darkenn-${String(generatorVersion)}`,
    String(puzzleKey),
    Number(gridSize),
    String(difficulty),
  ];

  if (generatorVersion !== DAILY_GENERATOR_V1 && attemptIndex !== null) {
    fields.push(Number(attemptIndex));
  }

  return fields.join(":");
}

// Dependency-free unsigned 32-bit djb2 hash. This is deterministic diagnostics
// and seeding, not a cryptographic integrity primitive.
export function hashString32(value) {
  const input = String(value);
  let hash = 5381;

  for (let index = 0; index < input.length; index += 1) {
    hash = (((hash << 5) + hash) + input.charCodeAt(index)) >>> 0;
  }

  return hash;
}

// The board hash covers the canonical row-major 0/1 board string only.
export function createPuzzleHash(board) {
  if (!board.every((cell) => cell === 0 || cell === 1)) {
    throw new Error("Puzzle hash requires a binary board");
  }

  const boardString = board.join("");
  return `djb2-${hashString32(boardString).toString(16).padStart(8, "0")}`;
}

// Exact mulberry32 implementation used by daily-v1. Every intermediate value
// is coerced to the same unsigned/signed 32-bit representation as JavaScript.
export function createSeededRandom(seed) {
  let state = seed >>> 0;

  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace(items, random) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
}

function pickUniqueRandomIndexes(count, gridSize, random) {
  const available = Array.from(
    { length: gridSize * gridSize },
    (_, index) => index,
  );
  shuffleInPlace(available, random);
  return available.slice(0, count);
}

function applyMovesToSolvedBoard(gridSize, appliedMoves) {
  return appliedMoves.reduce(
    (board, moveIndex) => toggleCellAndNeighbours(board, moveIndex, gridSize),
    createEmptyBoard(gridSize),
  );
}

function pickForcedMove(appliedMoves, gridSize, random) {
  const cellCount = gridSize * gridSize;
  const usedMoves = new Set(appliedMoves);
  const unusedMoves = Array.from({ length: cellCount }, (_, index) => index)
    .filter((index) => !usedMoves.has(index));

  if (unusedMoves.length > 0) {
    return unusedMoves[Math.floor(random() * unusedMoves.length)];
  }

  return Math.floor(random() * cellCount);
}

// Generates a deterministic, solvable Daily puzzle. Existing callers may keep
// using the first four arguments; generatorVersion is explicit for fixtures and
// for future versioned implementations.
export function generateDailyPuzzle(
  puzzleKey,
  gridSize,
  difficulty,
  difficultyConfig,
  generatorVersion = DAILY_GENERATOR_VERSION,
) {
  if (generatorVersion === DAILY_GENERATOR_V1) {
    return generateDailyV1Puzzle(
      puzzleKey,
      gridSize,
      difficulty,
      difficultyConfig,
    );
  }

  if (generatorVersion === DAILY_GENERATOR_VERSION) {
    return generateDailyV2Puzzle({
      puzzleKey,
      gridSize,
      difficulty,
      difficultyConfig,
    });
  }

  throw new Error(`Unsupported Daily generator version: ${generatorVersion}`);
}

function generateDailyV1Puzzle(
  puzzleKey,
  gridSize,
  difficulty,
  difficultyConfig,
) {
  const generatorVersion = DAILY_GENERATOR_V1;
  const identity = {
    puzzleKey,
    gridSize,
    difficulty,
    generatorVersion,
  };
  const random = createSeededRandom(hashString32(getDailySeedInput(identity)));
  const moveCount = getPuzzleMoveCount(
    gridSize,
    difficulty,
    difficultyConfig,
  );

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const appliedMoves = pickUniqueRandomIndexes(
      moveCount,
      gridSize,
      random,
    );
    const board = applyMovesToSolvedBoard(gridSize, appliedMoves);

    if (!isBoardSolved(board)) {
      return buildPuzzleResult(identity, board, appliedMoves);
    }
  }

  // Preserve daily-v1's bounded retry and forced-move fallback exactly.
  const appliedMoves = pickUniqueRandomIndexes(moveCount, gridSize, random);
  let board = applyMovesToSolvedBoard(gridSize, appliedMoves);

  if (isBoardSolved(board)) {
    const forcedMove = pickForcedMove(appliedMoves, gridSize, random);
    appliedMoves.push(forcedMove);
    board = toggleCellAndNeighbours(board, forcedMove, gridSize);
  }

  return buildPuzzleResult(identity, board, appliedMoves);
}

function generateDailyV2Puzzle({
  puzzleKey,
  gridSize,
  difficulty,
  difficultyConfig,
  maxAttempts = getDailyCalibrationAttemptLimit(gridSize, difficulty),
}) {
  const generatorVersion = DAILY_GENERATOR_VERSION;
  const identity = {
    puzzleKey,
    gridSize,
    difficulty,
    generatorVersion,
  };
  const band = getDailyMinMoveBand(gridSize, difficulty);

  if (!band) {
    throw new Error(`Unsupported Daily v2 bracket: ${gridSize} ${difficulty}`);
  }

  const moveCount = getDailySourceMoveTarget(gridSize, difficulty) ?? getPuzzleMoveCount(
    gridSize,
    difficulty,
    difficultyConfig,
  );
  let closestCandidate = null;

  for (let attemptIndex = 0; attemptIndex < maxAttempts; attemptIndex += 1) {
    const seedInput = getDailySeedInput({ ...identity, attemptIndex });
    const random = createSeededRandom(hashString32(seedInput));
    const appliedMoves = pickUniqueRandomIndexes(
      moveCount,
      gridSize,
      random,
    );
    const board = applyMovesToSolvedBoard(gridSize, appliedMoves);

    const hardness = getPuzzleHardness(board, gridSize);

    if (!hardness.isSolvable || isBoardSolved(board)) {
      continue;
    }

    const candidate = buildPuzzleResult(identity, board, appliedMoves, {
      minMoves: hardness.minMoves,
      solution: hardness.minSolution,
      calibrationMatched: isMinMovesInBand(hardness.minMoves, band),
      calibrationAttempt: attemptIndex + 1,
      puzzleSeed: seedInput,
    });
    const distance = getBandDistance(hardness.minMoves, band);

    if (
      !closestCandidate ||
      distance < closestCandidate.bandDistance ||
      (
        distance === closestCandidate.bandDistance &&
        candidate.minMoves > closestCandidate.result.minMoves
      )
    ) {
      closestCandidate = { result: candidate, bandDistance: distance };
    }

    if (candidate.calibrationMatched) {
      return candidate;
    }
  }

  if (!closestCandidate) {
    throw new Error("Daily v2 calibration could not produce a solvable puzzle");
  }

  return {
    ...closestCandidate.result,
    calibrationMatched: false,
    fallbackReason: "closest_min_moves",
  };
}

function buildPuzzleResult(identity, board, appliedMoves, metadata = {}) {
  return {
    board,
    appliedMoves,
    puzzleHash: createPuzzleHash(board),
    canonicalIdentity: serializeDailyIdentity(identity),
    ...metadata,
  };
}
