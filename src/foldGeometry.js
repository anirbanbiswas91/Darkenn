export const BOARD_SIZE = 4;

const ACTIVE_AXES = {
  none: [],
  vertical: ["vertical"],
  horizontal: ["horizontal"],
  both: ["vertical", "horizontal"],
};

export function isFoldAxisActive(orientation, axis) {
  return ACTIVE_AXES[orientation]?.includes(axis) ?? false;
}

export function getFoldLayouts(axes, allowDoubleFold) {
  const layouts = ["none", ...ACTIVE_AXES.both.filter((axis) => axes.includes(axis))];
  if (allowDoubleFold && layouts.length === 3) layouts.push("both");
  return layouts;
}

function layerCoordinates(index, size, folded) {
  if (!folded) return [index];
  const base = Math.floor(size / 2) + index;
  const mirror = size - 1 - base;
  // The middle line of an odd sheet is present on only one layer.
  return base === mirror ? [base] : [base, mirror];
}

export function getLayout(orientation, size = BOARD_SIZE) {
  const vertical = isFoldAxisActive(orientation, "vertical");
  const horizontal = isFoldAxisActive(orientation, "horizontal");
  const rows = horizontal ? Math.ceil(size / 2) : size;
  const columns = vertical ? Math.ceil(size / 2) : size;
  const stacks = Array.from({ length: rows * columns }, (_, index) => {
    const rowLayers = layerCoordinates(Math.floor(index / columns), size, horizontal);
    const columnLayers = layerCoordinates(index % columns, size, vertical);
    return rowLayers.flatMap((row) => columnLayers.map((column) => row * size + column));
  });
  return { rows, columns, stacks };
}

function affectedStacks({ rows, columns }, index) {
  if (!Number.isInteger(index) || index < 0 || index >= rows * columns) return [];

  const row = Math.floor(index / columns);
  const column = index % columns;
  const neighbors = [index];
  if (row > 0) neighbors.push(index - columns);
  if (row < rows - 1) neighbors.push(index + columns);
  if (column > 0) neighbors.push(index - 1);
  if (column < columns - 1) neighbors.push(index + 1);
  return neighbors;
}

export function getAffectedStacks(index, orientation, size = BOARD_SIZE) {
  return affectedStacks(getLayout(orientation, size), index);
}

export function toggleStack(board, index, orientation) {
  const layout = getLayout(orientation, Math.sqrt(board.length));
  const affectedCells = new Set(affectedStacks(layout, index).flatMap((stack) => layout.stacks[stack]));
  return board.map((light, cell) => affectedCells.has(cell) ? Number(!light) : light);
}
