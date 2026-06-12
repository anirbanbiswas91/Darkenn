import { solveBoard } from "./solver.js";

export const DAILY_MIN_MOVE_BANDS = {
  4: {
    easy: { min: 2, max: 3 },
    medium: { min: 4, max: 4 },
    hard: { min: 5, max: 6 },
    expert: { min: 7, max: 7 },
  },
  5: {
    easy: { min: 5, max: 6 },
    medium: { min: 7, max: 9 },
    hard: { min: 10, max: 11 },
    expert: { min: 12, max: 15 },
  },
  6: {
    easy: { min: 8, max: 10 },
    medium: { min: 14, max: 17 },
    hard: { min: 21, max: 24 },
    expert: { min: 28, max: 31 },
  },
  7: {
    easy: { min: 11, max: 13 },
    medium: { min: 20, max: 23 },
    hard: { min: 30, max: 34 },
    expert: { min: 37, max: 42 },
  },
};

export const DAILY_SOURCE_MOVE_TARGETS = {
  4: { easy: 3, medium: 4, hard: 6, expert: 7 },
  5: { easy: 6, medium: 9, hard: 11, expert: 13 },
  6: { easy: 9, medium: 16, hard: 23, expert: 29 },
  7: { easy: 12, medium: 22, hard: 32, expert: 39 },
};

export function getDailyMinMoveBand(gridSize, difficulty) {
  return DAILY_MIN_MOVE_BANDS[Number(gridSize)]?.[String(difficulty)] ?? null;
}

export function getDailyCalibrationAttemptLimit(gridSize, difficulty) {
  return Number(gridSize) === 4 && String(difficulty) === "expert" ? 256 : 80;
}

export function getDailySourceMoveTarget(gridSize, difficulty) {
  return DAILY_SOURCE_MOVE_TARGETS[Number(gridSize)]?.[String(difficulty)] ?? null;
}

export function getPuzzleHardness(board, gridSize) {
  const result = solveBoard(board, gridSize);

  if (!result) {
    return {
      isSolvable: false,
      minMoves: null,
      minSolution: [],
    };
  }

  return {
    isSolvable: true,
    minMoves: result.moveCount,
    minSolution: [...result.moveIndexes],
  };
}

export function isMinMovesInBand(minMoves, band) {
  return (
    Number.isInteger(minMoves) &&
    band !== null &&
    minMoves >= band.min &&
    minMoves <= band.max
  );
}

export function getBandDistance(minMoves, band) {
  if (!Number.isInteger(minMoves) || !band) return Number.POSITIVE_INFINITY;
  if (minMoves < band.min) return band.min - minMoves;
  if (minMoves > band.max) return minMoves - band.max;
  return 0;
}
