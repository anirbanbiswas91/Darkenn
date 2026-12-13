import test from "node:test";
import assert from "node:assert/strict";
import { getAffectedStacks, getLayout } from "../src/foldGeometry.js";
import { position, routeTap, sampleField, startField } from "../src/liquidField.js";
import * as demo from "../prototypes/liquid-light/field.js";
import { connections } from "../prototypes/liquid-light/connections.js";

// Use the reviewed candidate as the reference, including its exact light and
// highlight masks. Production never imports the comparison page or its variants.
const wave = demo.VARIANTS.findIndex(({ name }) => name === "Luminous Wave");

function change(layout, clickedIndex, changedIndices, mask) {
  const before = [], after = [];
  for (const slot of changedIndices) {
    before[slot] = layout.stacks[slot].map(() => {
      const bit = mask & 1;
      mask >>= 1;
      return bit;
    });
    after[slot] = before[slot].map((bit) => 1 - bit);
  }
  return { before, after, clickedIndex, changedIndices, columns: layout.columns };
}

function expected(tap, folded) {
  if (folded) {
    const edges = connections(tap, "combined");
    return { edges, bulbs: demo.foldedWave(tap, edges) };
  }
  return demo.routeTap(tap);
}

function compare(tap, folded, checked) {
  const reference = expected(tap, folded);
  // Full Light and Daily pass row-major board diffs instead of center-first lists.
  const indices = [...tap.changedIndices].sort((a, b) => a - b);
  const { bulbs, edges } = routeTap({ ...tap, changedIndices: indices }, folded);
  assert.deepEqual(edges, reference.edges.map(({ center, slot, dx, dy, inward, direction }) =>
    ({ center, slot, dx, dy, direction: folded ? direction : inward ? -1 : 1 })));
  assert.equal(bulbs.length, reference.bulbs.length);
  for (const [i, bulb] of bulbs.entries()) {
    const { offset, delay = 0, ...shape } = reference.bulbs[i];
    assert.deepEqual(bulb, { ...shape, delay });
    // Routes depend on the local bits, but equal shapes share one arrival map.
    const key = [bulb.kind, bulb.to, bulb.center, bulb.delay, ...bulb.ports].join("/");
    if (checked.has(key)) continue;
    checked.add(key);
    for (const n of [16, 64]) {
      const field = startField(bulb, n);
      const original = demo.startField(reference.bulbs[i], n, wave);
      for (const time of [0, 50, 100, 185, 250, 300, 400, 500]) {
        assert.deepEqual(sampleField(field, time), demo.sampleField(original, time));
        assert.deepEqual(field.accent, original.accent);
      }
      assert.ok(field.light.every((v) => v === bulb.to));
    }
  }
}

test("flat Luminous Wave matches every single, corner, edge and interior illumination pattern", () => {
  const checked = new Set();
  let count = 0;
  for (const size of [1, 3]) {
    const layout = getLayout("none", size);
    for (const slot of layout.stacks.keys()) {
      const affected = getAffectedStacks(slot, "none", size);
      for (let mask = 0; mask < 2 ** affected.length; mask++) {
        compare(change(layout, slot, affected, mask), false, checked);
        count++;
      }
    }
  }
  assert.equal(count, 130);
});

test("all folded positions match the candidate across fixed centers, two layers and four layers", () => {
  const checked = new Set(), pairs = new Set();
  let count = 0;
  for (let size = 4; size <= 8; size++) {
    for (const axis of ["vertical", "horizontal", "both"]) {
      const layout = { size, ...getLayout(axis, size) };
      for (const [slot, layers] of layout.stacks.entries()) {
        count++;
        for (const layer of layers.keys()) {
          assert.deepEqual(position(slot, layer, layout), demo.position(slot, layer, layout));
        }
        const affected = getAffectedStacks(slot, axis, size);
        // Uniformity is the only condition involving the whole neighborhood.
        // Exercise every pair of adjacent stacks for every layer count and axis.
        for (const mask of [0, -1, 0x59a72]) compare(change(layout, slot, affected, mask), true, checked);
        for (const neighbor of affected.slice(1)) {
          const length = layout.stacks[neighbor].length;
          const dx = neighbor % layout.columns - slot % layout.columns;
          const dy = Math.floor(neighbor / layout.columns) - Math.floor(slot / layout.columns);
          const key = [layers.length, length, dx, dy].join("/");
          if (pairs.has(key)) continue;
          pairs.add(key);
          for (let mask = 0; mask < 2 ** (layers.length + length); mask++) {
            compare(change(layout, slot, [slot, neighbor], mask), true, checked);
          }
        }
      }
    }
  }
  assert.equal(count, 256);
});

test("retargeting all 20 visible bulbs retains spatial masks and matches the approved reversal", () => {
  const layout = getLayout("both", 8);
  const tap = change(layout, 5, getAffectedStacks(5, "both", 8), 0x59a72);
  const reverse = { ...tap, before: tap.after, after: tap.before };
  const initial = routeTap(tap, true).bulbs;
  const reversed = routeTap(reverse, true).bulbs;
  const reference = expected(reverse, true).bulbs;
  assert.equal(initial.length, 20);
  for (const [i, bulb] of initial.entries()) {
    const prior = sampleField(startField(bulb, 32), 222);
    const field = startField(reversed[i], 32, prior);
    const original = demo.startField(reference[i], 32, wave, prior);
    assert.deepEqual(sampleField(field, 0), prior);
    for (const t of [60, 150, 280, 500]) {
      assert.deepEqual(sampleField(field, t), demo.sampleField(original, t));
      assert.deepEqual(field.accent, original.accent);
    }
    assert.ok(field.light.every((v) => v === bulb.from));
  }
});

test("omitted, duplicate, wrapped and diagonal slots never produce extra edges", () => {
  const tap = change(getLayout("none", 4), 3, [3, 2, 4, 6, 7], 0xff);
  tap.changedIndices.push(2, 1);
  for (const folded of [false, true]) {
    const { edges, bulbs } = routeTap(tap, folded);
    assert.deepEqual(edges.map(({ slot }) => slot), [7, 2]);
    assert.deepEqual(bulbs.map(({ slot }) => slot), [3, 7, 2]);
    assert.deepEqual(routeTap({ ...tap, changedIndices: [2] }, folded), { bulbs: [], edges: [] });
  }
});
