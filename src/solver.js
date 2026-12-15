import { getNeighbourIndexes, toggleCellAndNeighbours } from "./board.js?v=polish-feedback-r1";

const TOGGLE_MATRIX_CACHE = new Map();

// Build the binary matrix A where A[row][col] is 1 when pressing col toggles row.
export function buildToggleMatrix(gridSize) {
  if (TOGGLE_MATRIX_CACHE.has(gridSize)) return TOGGLE_MATRIX_CACHE.get(gridSize);
  const totalCells = gridSize * gridSize;
  const matrix = Array.from(
    { length: totalCells },
    () => new Array(totalCells).fill(0),
  );

  for (let pressIndex = 0; pressIndex < totalCells; pressIndex += 1) {
    const affectedIndexes = [pressIndex, ...getNeighbourIndexes(pressIndex, gridSize)];

    affectedIndexes.forEach((cellIndex) => {
      matrix[cellIndex][pressIndex] = 1;
    });
  }

  TOGGLE_MATRIX_CACHE.set(gridSize, matrix);
  return matrix;
}

export function solveBoard(board, gridSize) {
  const totalCells = gridSize * gridSize;

  if (board.length !== totalCells) return null;

  const matrix = buildToggleMatrix(gridSize);
  const augmentedMatrix = matrix.map((row, rowIndex) => [
    ...row,
    board[rowIndex] & 1,
  ]);
  const elimination = reduceToRowEchelon(augmentedMatrix, totalCells);

  if (hasContradiction(elimination.matrix, totalCells)) return null;

  const particularSolution = buildParticularSolution(
    elimination.matrix,
    elimination.pivotColumns,
    totalCells,
  );
  const basisVectors = buildNullspaceBasis(
    elimination.matrix,
    elimination.pivotColumns,
    elimination.freeColumns,
    totalCells,
  );
  const bestSolution = findLowestWeightSolution(particularSolution, basisVectors);
  const moveIndexes = getMoveIndexes(bestSolution);
  const solvedBoard = applySolution(board, moveIndexes, gridSize);

  if (solvedBoard.some((cell) => cell !== 0)) return null;

  return {
    solution: bestSolution,
    moveIndexes,
    moveCount: moveIndexes.length,
  };
}

export function applySolution(board, moveIndexes, gridSize) {
  return moveIndexes.reduce(
    (currentBoard, moveIndex) => toggleCellAndNeighbours(currentBoard, moveIndex, gridSize),
    [...board],
  );
}

export function getMinimumMoveCount(board, gridSize) {
  return solveBoard(board, gridSize)?.moveCount ?? null;
}

function reduceToRowEchelon(sourceMatrix, variableCount) {
  const matrix = sourceMatrix.map((row) => [...row]);
  const pivotColumns = [];
  let pivotRow = 0;

  for (let column = 0; column < variableCount && pivotRow < matrix.length; column += 1) {
    const selectedRow = findPivotRow(matrix, pivotRow, column);

    if (selectedRow === -1) continue;

    swapRows(matrix, pivotRow, selectedRow);

    // XOR the pivot row into every other row with a 1 in this column.
    // This produces reduced form directly, making back substitution unnecessary.
    for (let row = 0; row < matrix.length; row += 1) {
      if (row !== pivotRow && matrix[row][column] === 1) {
        xorRows(matrix[row], matrix[pivotRow], column);
      }
    }

    pivotColumns.push(column);
    pivotRow += 1;
  }

  return {
    matrix,
    pivotColumns,
    freeColumns: getFreeColumns(pivotColumns, variableCount),
  };
}

function findPivotRow(matrix, startRow, column) {
  for (let row = startRow; row < matrix.length; row += 1) {
    if (matrix[row][column] === 1) return row;
  }

  return -1;
}

function swapRows(matrix, firstRow, secondRow) {
  if (firstRow === secondRow) return;

  [matrix[firstRow], matrix[secondRow]] = [matrix[secondRow], matrix[firstRow]];
}

function xorRows(targetRow, pivotRow, startColumn) {
  for (let column = startColumn; column < targetRow.length; column += 1) {
    targetRow[column] ^= pivotRow[column];
  }
}

function getFreeColumns(pivotColumns, variableCount) {
  const pivotSet = new Set(pivotColumns);
  const freeColumns = [];

  for (let column = 0; column < variableCount; column += 1) {
    if (!pivotSet.has(column)) freeColumns.push(column);
  }

  return freeColumns;
}

function hasContradiction(matrix, variableCount) {
  return matrix.some((row) => (
    row.slice(0, variableCount).every((value) => value === 0)
    && row[variableCount] === 1
  ));
}

function buildParticularSolution(matrix, pivotColumns, variableCount) {
  const solution = new Array(variableCount).fill(0);

  pivotColumns.forEach((pivotColumn, rowIndex) => {
    solution[pivotColumn] = matrix[rowIndex][variableCount];
  });

  return solution;
}

function buildNullspaceBasis(matrix, pivotColumns, freeColumns, variableCount) {
  return freeColumns.map((freeColumn) => {
    const basisVector = new Array(variableCount).fill(0);
    basisVector[freeColumn] = 1;

    pivotColumns.forEach((pivotColumn, rowIndex) => {
      basisVector[pivotColumn] = matrix[rowIndex][freeColumn];
    });

    return basisVector;
  });
}

function findLowestWeightSolution(particularSolution, basisVectors) {
  let bestSolution = particularSolution;
  let bestWeight = countOnes(particularSolution);
  const combinationCount = 2 ** basisVectors.length;

  for (let mask = 1; mask < combinationCount; mask += 1) {
    const candidate = [...particularSolution];

    basisVectors.forEach((basisVector, basisIndex) => {
      if ((mask & (1 << basisIndex)) !== 0) {
        xorVector(candidate, basisVector);
      }
    });

    const candidateWeight = countOnes(candidate);

    if (candidateWeight < bestWeight) {
      bestSolution = candidate;
      bestWeight = candidateWeight;
    }
  }

  return bestSolution;
}

function xorVector(targetVector, sourceVector) {
  for (let index = 0; index < targetVector.length; index += 1) {
    targetVector[index] ^= sourceVector[index];
  }
}

function countOnes(values) {
  return values.reduce((total, value) => total + value, 0);
}

function getMoveIndexes(solution) {
  return solution
    .map((value, index) => (value === 1 ? index : null))
    .filter((index) => index !== null);
}
