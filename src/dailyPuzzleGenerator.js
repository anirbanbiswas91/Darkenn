import { createEmptyBoard, isBoardSolved, toggleCellAndNeighbours } from "./board.js";
import { getPuzzleMoveCount } from "./puzzleGenerator.js";

function djb2Hash(str) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = (((hash << 5) + hash) + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace(items, rng) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

function pickUniqueRandomIndexes(count, gridSize, rng) {
  const available = Array.from({ length: gridSize * gridSize }, (_, i) => i);
  shuffleInPlace(available, rng);
  return available.slice(0, count);
}

function applyMovesToSolvedBoard(gridSize, appliedMoves) {
  return appliedMoves.reduce(
    (board, moveIndex) => toggleCellAndNeighbours(board, moveIndex, gridSize),
    createEmptyBoard(gridSize),
  );
}

function pickForcedMove(appliedMoves, gridSize, rng) {
  const cellCount = gridSize * gridSize;
  const usedMoves = new Set(appliedMoves);
  const unusedMoves = Array.from({ length: cellCount }, (_, i) => i)
    .filter((i) => !usedMoves.has(i));
  if (unusedMoves.length > 0) {
    return unusedMoves[Math.floor(rng() * unusedMoves.length)];
  }
  return Math.floor(rng() * cellCount);
}

// Generates a deterministic, solvable Lights Out puzzle.
// Same puzzleKey + gridSize + difficultyKey always produces the same board.
export function generateDailyPuzzle(puzzleKey, gridSize, difficultyKey, difficultyConfig) {
  const seedStr = `darkenn-daily-v1:${puzzleKey}:${gridSize}:${difficultyKey}`;
  const rng = mulberry32(djb2Hash(seedStr));
  const moveCount = getPuzzleMoveCount(gridSize, difficultyKey, difficultyConfig);

  for (let attempt = 0; attempt < 12; attempt++) {
    const appliedMoves = pickUniqueRandomIndexes(moveCount, gridSize, rng);
    const board = applyMovesToSolvedBoard(gridSize, appliedMoves);
    if (!isBoardSolved(board)) {
      return { board, appliedMoves };
    }
  }

  // Fallback: force at least one unsolved move.
  const appliedMoves = pickUniqueRandomIndexes(moveCount, gridSize, rng);
  let board = applyMovesToSolvedBoard(gridSize, appliedMoves);
  if (isBoardSolved(board)) {
    const forced = pickForcedMove(appliedMoves, gridSize, rng);
    appliedMoves.push(forced);
    board = toggleCellAndNeighbours(board, forced, gridSize);
  }
  return { board, appliedMoves };
}
