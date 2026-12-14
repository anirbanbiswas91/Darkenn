import test from "node:test";
import assert from "node:assert/strict";
import { getNeighbourIndexes, isBoardSolved, toggleCellAndNeighbours } from "../../src/board.js";
import { getLayout, toggleStack } from "../../src/foldGeometry.js";
import { FULL_LIGHT_CAMPAIGN } from "../../src/fullLightCampaign.js";
import { HALF_LIGHT_CAMPAIGN } from "../../src/foldGame.js";
import { SCENARIOS, createExample, project, stressSlot, tapExample } from "./examples.js";

const layouts = ["full", "none", "vertical", "horizontal", "both"];
const sizes = (layout) => layout === "full" ? [3, 4, 5, 6, 7] : [4, 5, 6, 7, 8];

test("Full Light starters match the six unmodified campaign fixtures", () => {
  const stages = FULL_LIGHT_CAMPAIGN.filter((p) => p.size === 3);
  for (const [scenario, stage] of Object.entries({
    outward: 10, inward: 3, mixed: 11, birth: 28, absorb: 58, win: 1,
  })) {
    const example = createExample({ layout: "full", size: 3, scenario });
    assert.equal(example.stage, stage);
    assert.deepEqual(example.board, stages[stage - 1].initialBoard);
    assert.equal(example.slot, scenario === "win" ? 0 : 4);
  }
});

test("the folded corner fixture opens the first compatible stage from Stage 3 and taps only the top-right, left and below", () => {
  for (const size of [4, 5, 6, 7, 8]) {
    const stages = HALF_LIGHT_CAMPAIGN.filter((p) => p.size === size);
    for (const layout of ["vertical", "horizontal", "both"]) {
      const example = createExample({ layout, size, scenario: "corner" });
      const stage = size === 4 ? { vertical: 3, horizontal: 6, both: 13 }[layout] : 3;
      const source = stages[stage - 1].initialBoard;
      const { columns, stacks } = getLayout(layout, size);
      const topRight = columns - 1;
      assert.equal(example.stage, stage);
      assert.deepEqual(example.board, source);
      assert.equal(example.slot, topRight);
      const tap = tapExample(example, example.slot);
      assert.deepEqual(tap.before, stacks.map((stack) => stack.map((i) => source[i])));
      assert.deepEqual(tap.changedIndices, [topRight, topRight + columns, topRight - 1]);
      assert.deepEqual(tap.next.board, toggleStack(source, topRight, layout));
      assert.deepEqual(tap.after, project(tap.next));
    }
  }
});

test("8×8 Stage 3 double fold demonstrates balanced, gaining and draining stacks in one tap", () => {
  const example = createExample({ layout: "both", size: 8, scenario: "corner" });
  const { before, after } = tapExample(example, example.slot);
  const counts = (values) => [3, 2, 7].map((slot) => values[slot].filter(Boolean).length);
  assert.deepEqual(counts(before), [2, 1, 4]);
  assert.deepEqual(counts(after), [2, 3, 0]);
  assert.deepEqual(after[3], before[3].map((bit) => 1 - bit));
});

test("each scenario has the intended local flow in every available layout", () => {
  for (const layout of layouts) {
    for (const size of sizes(layout)) {
      for (const { id: scenario } of SCENARIOS) {
        const example = createExample({ layout, size, scenario });
        const { stacks, board, slot, columns } = example;
        const { before, after, changedIndices, next } = tapExample(example, slot);
        const context = [layout, size, scenario].join(" ");
        assert.equal(isBoardSolved(board), false, context);
        assert.equal(isBoardSolved(next.board), scenario === "win", context);
        assert.deepEqual(before, project(example));
        assert.deepEqual(after, project(next));
        for (let i = 0; i < stacks.length; i++) {
          const distance = Math.abs(i % columns - slot % columns)
            + Math.abs(Math.floor(i / columns) - Math.floor(slot / columns));
          assert.equal(changedIndices.includes(i), distance <= 1, context);
          if (distance > 1) {
            assert.deepEqual(before[i], after[i], context);
            continue;
          }
          assert.deepEqual(after[i], before[i].map((v) => 1 - v), context);
          if (scenario === "mixed" && stacks[i].length > 1) {
            assert.ok(before[i].includes(1) && before[i].includes(0), context);
          } else {
            const lit = {
              birth: false, absorb: true, win: true, outward: i === slot,
              inward: i !== slot, mixed: Math.floor(i / columns) === Math.floor(slot / columns),
            }[scenario];
            assert.ok(before[i].every((v) => v === Number(lit)), context);
          }
        }
      }
    }
  }
});

test("double-fold corners flip three stacks, odd centers stay single and 8×8 reaches 20 bulbs", () => {
  const folded = (size) => createExample({ layout: "both", size, scenario: "mixed" });
  const small = folded(4);
  for (let i = 0; i < 4; i++) {
    const tap = tapExample(small, i);
    assert.equal(tap.changedIndices.length, 3);
    assert.deepEqual(tap.before[3 - i], tap.after[3 - i]);
  }
  for (const size of [5, 7]) {
    const { stacks, columns } = folded(size);
    assert.equal(stacks[0].length, 1);
    assert.equal(stacks[1].length, 2);
    assert.equal(stacks[columns].length, 2);
    assert.equal(stacks[columns + 1].length, 4);
  }
  const large = folded(8);
  const tap = tapExample(large, large.slot);
  assert.equal(tap.changedIndices.flatMap((i) => large.stacks[i]).length, 20);
});

test("100-tap stress patterns preserve every intermediate engine result and reject invalid taps", () => {
  for (const layout of layouts) {
    for (const size of sizes(layout)) {
      const anchor = createExample({ layout, size, scenario: "mixed" });
      const { stacks, orientation, half } = anchor;
      assert.deepEqual(stacks, getLayout(orientation, size).stacks);
      for (const invalid of [-1, stacks.length, 0.5, NaN]) assert.equal(tapExample(anchor, invalid), null);
      for (const pattern of ["repeat", "adjacent", "circle", "distant", "random"]) {
        let current = anchor;
        let expected = anchor.board.slice();
        const touched = new Set();
        for (let step = 0; step < 100; step++) {
          const slot = stressSlot(anchor, pattern, step);
          touched.add(slot);
          const tap = tapExample(current, slot);
          assert.deepEqual(current.board, expected);
          expected = half ? toggleStack(expected, slot, orientation) : toggleCellAndNeighbours(expected, slot, size);
          if (!half) assert.deepEqual(tap.changedIndices, [slot, ...getNeighbourIndexes(slot, size)]);
          assert.deepEqual(tap.next.board, expected);
          current = tap.next;
        }
        if (pattern === "random") assert.ok(touched.size >= 3);
        else assert.equal(touched.size, { repeat: 1, adjacent: 2, circle: 4, distant: 2 }[pattern]);
      }
    }
  }
});
