import assert from "node:assert/strict";
import test from "node:test";
import { getAffectedStacks, getLayout, toggleStack } from "../src/foldGeometry.js";
import { canFoldSide, foldSide, getFoldView } from "../src/foldView.js";
import { position } from "../src/liquidField.js";

function* folds() {
  for (let size = 4; size <= 8; size++) {
    for (const vertical of [null, "left", "right"]) {
      for (const horizontal of [null, "top", "bottom"]) {
        const orientation = vertical && horizontal ? "both" : vertical ? "vertical" : horizontal ? "horizontal" : "none";
        const view = getFoldView(orientation, size, { vertical, horizontal });
        yield { size, vertical, horizontal, orientation, view };
      }
    }
  }
}

// Fold each bulb from the original flat sheet onto its physical landing spot.
// This also makes odd center lines land exactly once, with no special cases.
function land(index, size, side) {
  if (!side) return index;
  const mirrored = size - 1 - index;
  return side === "left" || side === "top" ? Math.max(index, mirrored) : Math.min(index, mirrored);
}

test("each crease accepts either side until folded, then only its moving flap can reopen", () => {
  const rules = { axes: ["vertical", "horizontal"], allowDoubleFold: true };
  assert.equal(foldSide({}, "vertical"), "left");
  assert.equal(foldSide({}, "horizontal"), "top");
  for (const { orientation, vertical, horizontal } of folds()) {
    const game = { orientation, foldSides: { vertical, horizontal } };
    for (const [axis, edges] of [["vertical", ["left", "right"]], ["horizontal", ["top", "bottom"]]]) {
      const active = game.foldSides[axis];
      if (active) assert.equal(foldSide(game, axis), active);
      for (const side of edges) {
        const canToggle = !active || side === active;
        assert.equal(canFoldSide(game, rules, axis, side), canToggle);
        assert.equal(canFoldSide({ ...game, solved: true }, rules, axis, side), false);
        assert.equal(canFoldSide(game, { ...rules, axes: [] }, axis, side), false);
        assert.equal(canFoldSide(game, { ...rules, allowDoubleFold: false }, axis, side),
          orientation === "none" || side === active);
      }
    }
    assert.equal(canFoldSide(game, rules, "vertical", "bottom"), false);
    assert.equal(canFoldSide(game, rules, "horizontal", "left"), false);
  }
});

test("liquid light lands on every physical bulb after a fold from any side", () => {
  for (const { size, vertical, horizontal, view } of folds()) {
    const layout = { size, ...view };
    view.stacks.forEach((stack, slot) => {
      stack.forEach((bulb, layer) => {
        const { row, col } = position(slot, layer, layout);
        assert.equal(row, land(Math.floor(bulb / size), size, horizontal));
        assert.equal(col, land(bulb % size, size, vertical));
      });
    });
  }
});

test("all four flaps and every double fold land in the correct half or quarter", () => {
  for (const { size, vertical, horizontal, view } of folds()) {
    const { rows, columns, rowOffset, columnOffset, stacks } = view;
    assert.equal(rows, horizontal ? Math.ceil(size / 2) : size);
    assert.equal(columns, vertical ? Math.ceil(size / 2) : size);
    assert.equal(rowOffset, horizontal === "top" ? Math.floor(size / 2) : 0);
    assert.equal(columnOffset, vertical === "left" ? Math.floor(size / 2) : 0);
    const expected = Array.from({ length: rows * columns }, () => []);
    // Descending sheet indices preserve the physical quadrant order.
    for (let i = size * size - 1; i >= 0; i--) {
      const row = land(Math.floor(i / size), size, horizontal);
      const column = land(i % size, size, vertical);
      expected[(row - rowOffset) * columns + column - columnOffset].push(i);
    }
    assert.deepEqual(stacks, expected);
    if (size % 2) {
      const mid = Math.floor(size / 2);
      assert.deepEqual(stacks[(mid - rowOffset) * columns + mid - columnOffset], [mid * size + mid]);
    }
  }
});

test("every visible tap maps to the same engine stack and every hint maps back", () => {
  let taps = 0;
  for (const { size, orientation, view } of folds()) {
    const engine = getLayout(orientation, size);
    const { stacks, columns, toEngine, toVisible } = view;
    const board = Array(size * size).fill(0);
    for (const index of stacks.keys()) {
      const canonical = toEngine(index);
      assert.deepEqual(engine.stacks[canonical], stacks[index]);
      assert.equal(toVisible(canonical), index);
      const neighbors = [...stacks.keys()].filter((i) => {
        const dy = Math.abs(Math.floor(index / columns) - Math.floor(i / columns));
        return dy + Math.abs(index % columns - i % columns) <= 1;
      });
      const affected = getAffectedStacks(canonical, orientation, size).map(toVisible);
      assert.deepEqual(affected.sort((a, b) => a - b), neighbors);
      const changed = new Set(neighbors.flatMap((slot) => stacks[slot]));
      const next = toggleStack(board, canonical, orientation);
      assert.deepEqual(next, board.map((_, i) => Number(changed.has(i))));
      taps++;
    }
  }
  assert.equal(taps, 810); // 190 flat positions, 404 single folds, 216 double folds.
});

test("an inactive side cannot reflect the board after unfolding", () => {
  for (const { size, orientation } of folds()) {
    const view = getFoldView(orientation, size, {
      vertical: orientation === "horizontal" || orientation === "none" ? "right" : "left",
      horizontal: orientation === "vertical" || orientation === "none" ? "bottom" : "top",
    });
    const { stacks } = getLayout(orientation, size);
    assert.deepEqual(view.stacks, stacks);
    assert.deepEqual(getFoldView(orientation, size).stacks, stacks);
    assert.equal(view.toEngine(-1), -1);
    assert.equal(view.toVisible(undefined), undefined);
  }
});
