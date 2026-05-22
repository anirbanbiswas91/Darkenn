// Pure board helpers for Darkenn's cell state and toggle rules.

export function createEmptyBoard(gridSize) {
  return new Array(gridSize * gridSize).fill(0);
}

export function getNeighbourIndexes(index, gridSize) {
  const row = Math.floor(index / gridSize);
  const col = index % gridSize;
  const neighbours = [];

  if (row > 0) neighbours.push(index - gridSize);
  if (row < gridSize - 1) neighbours.push(index + gridSize);
  if (col > 0) neighbours.push(index - 1);
  if (col < gridSize - 1) neighbours.push(index + 1);

  return neighbours;
}

export function toggleCellAndNeighbours(board, index, gridSize) {
  const indexesToToggle = new Set([index, ...getNeighbourIndexes(index, gridSize)]);

  return board.map((cell, cellIndex) => (
    indexesToToggle.has(cellIndex) ? Number(!cell) : cell
  ));
}

export function countLightsOn(board) {
  return board.filter((cell) => cell === 1).length;
}

export function isBoardSolved(board) {
  return board.every((cell) => cell === 0);
}
