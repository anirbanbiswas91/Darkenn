export const CHASE_DIRECTIONS = Object.freeze(["down", "up", "right", "left"]);

function orient(height, width, direction) {
  switch (direction) {
    case "down": return [height, width, (row, column) => row * width + column];
    case "up": return [height, width, (row, column) => (height - 1 - row) * width + column];
    case "right": return [width, height, (row, column) => column * width + row];
    case "left": return [width, height, (row, column) => column * width + width - 1 - row];
    default: throw new RangeError("Unknown chase direction.");
  }
}

export function assertBinaryBoard(board, height, width) {
  if (!Number.isInteger(height) || !Number.isInteger(width) || height < 1 || height > 8 || width < 1 || width > 8
      || !Array.isArray(board) || board.length !== height * width
      || Array.from(board).some((bit) => bit !== 0 && bit !== 1)) {
    throw new TypeError("Expected a binary board with the given dimensions.");
  }
}

export function chaseRect(board, height, width, direction, firstMask = 0) {
  assertBinaryBoard(board, height, width);
  const [rows, columns, index] = orient(height, width, direction);
  const limit = 2 ** columns;
  if (!Number.isInteger(firstMask) || firstMask < 0 || firstMask >= limit) throw new RangeError("Invalid first-edge mask.");

  const lights = Array.from({ length: rows }, (_, row) => {
    let bits = 0;
    for (let col = 0; col < columns; col++) bits |= board[index(row, col)] << col;
    return bits;
  });
  const moves = [];
  const horizontal = (bits) => bits ^ ((bits << 1) & (limit - 1)) ^ (bits >> 1);
  let previous = 0;
  let press = firstMask;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      if (press & (1 << col)) moves.push(index(row, col));
    }
    const residual = lights[row] ^ horizontal(press) ^ previous;
    previous = press;
    press = residual;
  }
  const boardAfter = Array(board.length).fill(0);
  for (let col = 0; col < columns; col++) boardAfter[index(rows - 1, col)] = (press >> col) & 1;
  return { moves, residualMask: press, boardAfter };
}

const lookupByShape = new Map();

export function buildRectChaseLookup(height, width) {
  const shape = `${height}:${width}`;
  if (lookupByShape.has(shape)) return lookupByShape.get(shape);

  const lookup = new Map();
  const dark = Array(height * width).fill(0);
  for (let firstMask = 0; firstMask < 2 ** width; firstMask++) {
    const { moves, residualMask } = chaseRect(dark, height, width, "down", firstMask);
    if (moves.length < (lookup.get(residualMask)?.cost ?? Infinity)) {
      lookup.set(residualMask, { firstMask, cost: moves.length });
    }
  }
  lookupByShape.set(shape, lookup);
  return lookup;
}

export function simulateRectChase(board, height, width, direction) {
  const first = chaseRect(board, height, width, direction);
  const [rows, columns] = orient(height, width, direction);
  const correction = first.residualMask ? buildRectChaseLookup(rows, columns).get(first.residualMask) : null;
  const second = correction ? chaseRect(first.boardAfter, height, width, direction, correction.firstMask) : null;
  const firstPassSolved = first.residualMask === 0;
  const correctionMoves = second?.moves ?? [];
  const solved = firstPassSolved || second?.residualMask === 0;
  return {
    direction,
    firstPassMoves: first.moves,
    firstPassSolved,
    residualMask: first.residualMask,
    correctionFirstMask: correction?.firstMask ?? 0,
    correctionMoves,
    totalMoves: solved ? first.moves.length + correctionMoves.length : null,
    solved,
  };
}
