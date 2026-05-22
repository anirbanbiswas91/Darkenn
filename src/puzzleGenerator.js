import { createEmptyBoard, isBoardSolved, toggleCellAndNeighbours } from "./board.js";

const MAX_GENERATION_ATTEMPTS = 12;

// Solvable puzzle generation for Darkenn. Starts from solved and applies valid clicks.

export function generateSolvablePuzzle(gridSize, difficultyKey, difficultyConfig) {
  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const appliedMoves = pickUniqueRandomIndexes(getPuzzleMoveCount(gridSize, difficultyKey, difficultyConfig), gridSize);
    const board = applyMovesToSolvedBoard(gridSize, appliedMoves);

    if (!isBoardSolved(board)) {
      return { board, appliedMoves };
    }
  }

  return generateFallbackPuzzle(gridSize, difficultyKey, difficultyConfig);
}

export function getPuzzleMoveCount(gridSize, difficultyKey, difficultyConfig) {
  const difficultyPercent = difficultyConfig[difficultyKey];

  return Math.max(1, Math.round(gridSize * gridSize * difficultyPercent));
}

function applyMovesToSolvedBoard(gridSize, appliedMoves) {
  return appliedMoves.reduce(
    (board, moveIndex) => toggleCellAndNeighbours(board, moveIndex, gridSize),
    createEmptyBoard(gridSize),
  );
}

function generateFallbackPuzzle(gridSize, difficultyKey, difficultyConfig) {
  const appliedMoves = pickUniqueRandomIndexes(getPuzzleMoveCount(gridSize, difficultyKey, difficultyConfig), gridSize);
  let board = applyMovesToSolvedBoard(gridSize, appliedMoves);

  if (isBoardSolved(board)) {
    const forcedMove = pickForcedMove(appliedMoves, gridSize);
    appliedMoves.push(forcedMove);
    board = toggleCellAndNeighbours(board, forcedMove, gridSize);
  }

  return { board, appliedMoves };
}

function pickUniqueRandomIndexes(count, gridSize) {
  const availableIndexes = Array.from({ length: gridSize * gridSize }, (_, index) => index);
  shuffleInPlace(availableIndexes);

  return availableIndexes.slice(0, count);
}

function pickForcedMove(appliedMoves, gridSize) {
  const cellCount = gridSize * gridSize;
  const usedMoves = new Set(appliedMoves);
  const unusedMoves = Array.from({ length: cellCount }, (_, index) => index)
    .filter((index) => !usedMoves.has(index));

  if (unusedMoves.length > 0) {
    return unusedMoves[Math.floor(Math.random() * unusedMoves.length)];
  }

  return Math.floor(Math.random() * cellCount);
}

function shuffleInPlace(items) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
}
