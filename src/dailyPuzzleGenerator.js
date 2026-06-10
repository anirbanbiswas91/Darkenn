import {
  createEmptyBoard,
  isBoardSolved,
  toggleCellAndNeighbours,
} from "./board.js";
import { getPuzzleMoveCount } from "./puzzleGenerator.js";

export const DAILY_GENERATOR_VERSION = "daily-v1";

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

// daily-v1 must retain this exact seed text forever. Changing it would create a
// different official puzzle and therefore requires a new generator version.
export function getDailySeedInput({
  puzzleKey,
  gridSize,
  difficulty,
  generatorVersion = DAILY_GENERATOR_VERSION,
}) {
  return [
    `darkenn-${String(generatorVersion)}`,
    String(puzzleKey),
    Number(gridSize),
    String(difficulty),
  ].join(":");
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
  if (generatorVersion !== DAILY_GENERATOR_VERSION) {
    throw new Error(`Unsupported Daily generator version: ${generatorVersion}`);
  }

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

function buildPuzzleResult(identity, board, appliedMoves) {
  return {
    board,
    appliedMoves,
    puzzleHash: createPuzzleHash(board),
    canonicalIdentity: serializeDailyIdentity(identity),
  };
}
