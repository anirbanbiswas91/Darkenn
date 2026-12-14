import { createEmptyBoard, isBoardSolved, toggleCellAndNeighbours } from "../../src/board.js";
import { getAffectedStacks, getFoldLayouts, getLayout, toggleStack } from "../../src/foldGeometry.js?v=fold-r1";
import { FULL_LIGHT_CAMPAIGN } from "../../src/fullLightCampaign.js?v=launch-r3";
import { HALF_LIGHT_CAMPAIGN } from "../../src/foldGame.js?v=launch-r3";

export const SCENARIOS = [
  ["outward", "Outward", 10],
  ["inward", "Inward", 3],
  ["mixed", "Mixed", 11],
  ["birth", "Birth", 28],
  ["absorb", "Absorb", 58],
  ["win", "Last light", 1],
].map(([id, label, stage]) => ({ id, label, stage }));

export function project({ board, stacks }) {
  return stacks.map((stack) => stack.map((i) => board[i]));
}

export function tapExample(example, index) {
  const { board, size, orientation, half } = example;
  const changedIndices = getAffectedStacks(index, orientation, size);
  if (!changedIndices.length) return null;
  const next = half ? toggleStack(board, index, orientation) : toggleCellAndNeighbours(board, index, size);
  return {
    before: project(example), after: project({ ...example, board: next }), clickedIndex: index,
    changedIndices, columns: example.columns, next: { ...example, board: next, slot: index },
  };
}

// Solve only the visible neighborhood constraints. Each basis vector comes
// from a real engine tap, so the rest of the board stays a playable puzzle.
function prepare(example, scenario) {
  const { board, size, orientation, slot, stacks } = example;
  const affected = getAffectedStacks(slot, orientation, size);
  const indices = affected.flatMap((s) => stacks[s]);
  const mask = (values) => indices.reduce((bits, i, j) => bits | (values[i] << j), 0);
  const goal = board.slice();
  for (const s of affected) {
    stacks[s].forEach((i, layer) => {
      const horizontal = Math.abs(s - slot) === 1;
      const value = {
        birth: false, absorb: true, outward: s === slot, inward: s !== slot,
        mixed: stacks[s].length === 1 ? horizontal || s === slot : (layer + s) % 2 === 0,
      }[scenario];
      goal[i] = Number(value);
    });
  }
  let remainder = mask(board) ^ mask(goal);
  if (!remainder) return board;
  const basis = [];
  const empty = createEmptyBoard(size);
  const taps = [];
  for (const layout of new Set([orientation, "none"])) {
    getLayout(layout, size).stacks.forEach((_, i) => {
      taps.push(toggleStack(empty, i, layout));
    });
  }
  for (const tap of taps) {
    let bits = mask(tap);
    if (!bits) continue;
    let delta = tap;
    while (bits) {
      const j = 31 - Math.clz32(bits);
      if (!basis[j]) {
        basis[j] = { bits, delta };
        break;
      }
      bits ^= basis[j].bits;
      delta = delta.map((bit, k) => bit ^ basis[j].delta[k]);
    }
  }
  let result = board;
  while (remainder) {
    const pivot = basis[31 - Math.clz32(remainder)];
    if (!pivot) return board;
    result = result.map((bit, k) => bit ^ pivot.delta[k]);
    remainder ^= pivot.bits;
  }
  if (isBoardSolved(result)) {
    const outside = taps.find((tap) => mask(tap) === 0);
    if (outside) result = outside;
  }
  return result;
}

export function createExample({ scenario, size, layout }) {
  const half = layout !== "full";
  const orientation = half ? layout : "none";
  const { rows, columns, stacks } = getLayout(orientation, size);
  const stage = scenario === "corner" ? 3 : SCENARIOS.find(({ id }) => id === scenario).stage;
  const catalogue = (half ? HALF_LIGHT_CAMPAIGN : FULL_LIGHT_CAMPAIGN).filter((p) => p.size === size);
  // Early Half Light stages allow only some folds. Use a compatible starting
  // board so every preparation tap is legal for that puzzle.
  const source = catalogue.slice(stage - 1).find((puzzle) =>
    !half || getFoldLayouts(puzzle.axes, puzzle.allowDoubleFold).includes(orientation));
  const model = { board: source.initialBoard, size, orientation, half, rows, columns, stacks };
  const sourceStage = catalogue.indexOf(source) + 1;
  // The corner study uses the campaign position as dealt, including mixed stacks.
  if (scenario === "corner") return { ...model, slot: columns - 1, stage: sourceStage };
  model.slot = scenario === "win" ? 0 : Math.floor(rows / 2) * columns + Math.floor(columns / 2);
  const board = scenario === "win" ? toggleStack(createEmptyBoard(size), model.slot, orientation) : prepare(model, scenario);
  const unmodified = board.every((bit, i) => bit === source.initialBoard[i]);
  return { ...model, board, stage: unmodified ? sourceStage : null };
}

export function stressSlot({ slot, rows, columns, stacks }, pattern, step) {
  const i = Math.min(columns - 2, slot % columns) + Math.min(rows - 2, Math.floor(slot / columns)) * columns;
  if (pattern === "adjacent") return i + (step % 2);
  if (pattern === "distant") return step % 2 ? stacks.length - 1 : 0;
  if (pattern === "circle") return i + [0, 1, columns + 1, columns][step % 4];
  if (pattern === "random") {
    let n = Math.imul(step + 31, 0x9e3779b1);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) % stacks.length;
  }
  return slot;
}
