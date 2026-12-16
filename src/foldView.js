import { BOARD_SIZE, getLayout, isFoldAxisActive } from "./foldGeometry.js?v=polish-feedback-r3";

const EDGES = { vertical: ["left", "right"], horizontal: ["top", "bottom"] };

export function foldSide(game, axis) {
  return game.foldSides?.[axis] ?? EDGES[axis][0];
}

// A folded pair can only open from the flap that moved. The other axis
// remains independent on stages that introduce double folding.
export function canFoldSide(game, rules, axis, side) {
  if (game.solved || !rules.axes.includes(axis) || !EDGES[axis]?.includes(side)) return false;
  if (isFoldAxisActive(game.orientation, axis)) return side === foldSide(game, axis);
  return game.orientation === "none" || rules.allowDoubleFold;
}

// Folding the opposite flap changes where a stack sits, but pairs the same
// lights. Keep the engine's bottom-right indexing for hints and ranked taps.
export function getFoldView(orientation, size = BOARD_SIZE, sides = {}) {
  const { rows, columns, stacks } = getLayout(orientation, size);
  const reverseRows = sides.horizontal === "bottom" && isFoldAxisActive(orientation, "horizontal");
  const reverseColumns = sides.vertical === "right" && isFoldAxisActive(orientation, "vertical");

  // Reflection is its own inverse. Preserve the order of bulbs inside a stack.
  function reflect(index) {
    if (!Number.isInteger(index) || index < 0 || index >= stacks.length) return index;
    const row = Math.floor(index / columns);
    const column = index % columns;
    return (reverseRows ? rows - 1 - row : row) * columns
      + (reverseColumns ? columns - 1 - column : column);
  }

  return {
    rows,
    columns,
    rowOffset: reverseRows ? 0 : size - rows,
    columnOffset: reverseColumns ? 0 : size - columns,
    stacks: reverseRows || reverseColumns ? stacks.map((_, index) => stacks[reflect(index)]) : stacks,
    toEngine: reflect,
    toVisible: reflect,
  };
}
