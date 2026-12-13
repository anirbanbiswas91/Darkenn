import test from "node:test";
import assert from "node:assert/strict";
import { getAffectedStacks, getLayout } from "../../src/foldGeometry.js";
import {
  VARIANTS, arrival, foldedWave, neckStrength, position, routeTap, sampleField, smin, stackPorts, startField,
} from "./field.js";
import { connections } from "./connections.js";

const bits = (n, value) => Array.from({ length: n }, (_, i) => (value >> i) & 1);
const times = [0, 50, 100, 200, 300, 400, 500];
const bounded = (v) => v >= 0 && v <= 1;

function neighborhood(size, layout, clickedIndex) {
  return {
    size, ...getLayout(layout, size), clickedIndex,
    changedIndices: getAffectedStacks(clickedIndex, layout, size),
  };
}

function route(area, masks) {
  const before = area.stacks.map((stack, slot) => bits(stack.length, masks[area.changedIndices.indexOf(slot)] ?? 0));
  const after = before.map((values, slot) => area.changedIndices.includes(slot) ? values.map((v) => 1 - v) : values);
  const result = routeTap({ ...area, before, after });
  const { bulbs, edges, local } = result;
  const [center, ...neighbors] = area.changedIndices;
  const changed = area.changedIndices.flatMap((slot) => before[slot].map((_, layer) => slot * 4 + layer));
  assert.deepEqual(bulbs.map(({ slot, layer }) => slot * 4 + layer), changed);
  for (const { slot, layer, from, to, ports, kind } of bulbs) {
    assert.equal(from, before[slot][layer]);
    assert.equal(to, after[slot][layer]);
    assert.ok(kind !== "flow" || ports.length > 0);
    for (const [x, y] of ports) assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-6);
  }
  assert.deepEqual(edges.map(({ slot }) => slot), neighbors);
  for (const edge of edges) {
    assert.equal(edge.center, center);
    assert.equal(Math.abs(edge.dx) + Math.abs(edge.dy), 1);
    assert.equal(edge.dx, edge.slot % area.columns - center % area.columns);
    assert.equal(edge.dy, Math.floor(edge.slot / area.columns) - Math.floor(center / area.columns));
    assert.ok(edge.origin.length > 0 && edge.origin.every((b) => b.slot === center));
    assert.ok(edge.neighbor.length > 0 && edge.neighbor.every((b) => b.slot === edge.slot));
    const balance = before[edge.slot].reduce((sum, bit) => sum + (bit ? 1 : -1), 0);
    if (balance) assert.equal(edge.inward, balance > 0);
  }
  for (const { a, b } of local) {
    assert.equal(a.slot, b.slot);
    assert.equal(a.from, 1);
    assert.equal(b.from, 0);
  }
  return result;
}

function checkField(bulb, n, variant) {
  const field = startField(bulb, n, variant);
  assert.ok(field.map.every(bounded));
  for (const time of times) {
    const frame = sampleField(field, time);
    assert.ok(frame.every(bounded));
    assert.ok(field.accent.every((v) => v >= 0 && v <= 0.061));
    if (time === 0) assert.ok(frame.every((v) => v === bulb.from));
    if (time === 500) assert.ok(frame.every((v) => v === bulb.to));
  }
}

test("all flat patterns across every corner, edge and center, plus a single lamp", () => {
  let cases = 0;
  for (const size of [1, 3]) {
    for (let slot = 0; slot < size * size; slot++) {
      const area = neighborhood(size, "none", slot);
      const count = area.changedIndices.length;
      for (let mask = 0; mask < 2 ** count; mask++) {
        const { bulbs } = route(area, bits(count, mask));
        if (mask === 0) assert.equal(bulbs[0].kind, "birth");
        if (mask === 2 ** count - 1) assert.equal(bulbs[0].kind, "sink");
        for (const bulb of bulbs) {
          for (const variant of VARIANTS.keys()) checkField(bulb, 16, variant);
        }
        cases++;
      }
    }
  }
  assert.equal(cases, 2 + 4 * 8 + 4 * 16 + 32);
});

test("the folded wave has round centers and every neighboring layer faces the shared edge", () => {
  let positions = 0;
  for (let size = 4; size <= 8; size++) {
    for (const layout of ["vertical", "horizontal", "both"]) {
      for (const slot of getLayout(layout, size).stacks.keys()) {
        positions++;
        const area = neighborhood(size, layout, slot);
        const before = area.stacks.map((layers, s) => layers.map((_, i) => (s + i) % 2));
        const after = before.map((layers, s) => area.changedIndices.includes(s) ? layers.map((v) => 1 - v) : layers);
        const tap = { ...area, before, after };
        const bulbs = foldedWave(tap, connections(tap, "combined"));
        assert.equal(bulbs.length, area.changedIndices.flatMap((s) => before[s]).length);
        for (const bulb of bulbs) {
          const field = startField(bulb, 17, 2);
          const pixel = (x, y) => field.map[(8 + y) * 17 + 8 + x];
          if (bulb.slot === slot) {
            assert.equal(pixel(5, 0), pixel(0, -5));
            assert.equal(pixel(0, 5), pixel(-5, 0));
            assert.equal(pixel(3, 4), pixel(5, 0));
          } else {
            const x = slot % area.columns - bulb.slot % area.columns;
            const y = Math.floor(slot / area.columns) - Math.floor(bulb.slot / area.columns);
            assert.equal(pixel(5 * y, -5 * x), pixel(-5 * y, 5 * x));
            const near = pixel(6 * x, 6 * y), far = pixel(-6 * x, -6 * y);
            assert.ok(bulb.to ? near < far : near > far);
          }
          assert.ok(sampleField(field, 500).every((value) => value === after[bulb.slot][bulb.layer]));
        }
      }
    }
  }
  assert.equal(positions, 256);
});

test("mixed centers exchange light without an all-lit or all-dark flash", () => {
  const tap = { clickedIndex: 0, before: [[1, 0, 0, 1]], after: [[0, 1, 1, 0]] };
  const fields = foldedWave(tap, []).map((bulb) => startField(bulb, 48, 2));
  for (let t = 0; t <= 500; t += 10) {
    let lit = 0, samples = 0;
    for (const field of fields) {
      sampleField(field, t).forEach((value, i) => {
        if (Math.hypot(i % 48 - 23.5, Math.floor(i / 48) - 23.5) <= 24) {
          lit += value;
          samples++;
        }
      });
    }
    assert.ok(Math.abs(lit / samples - 0.5) < 0.015);
  }
});

test("folded stacks pair local opposites first and leave only one polarity for the trunk", () => {
  for (const n of [1, 2, 4]) {
    for (let mask = 0; mask < 2 ** n; mask++) {
      const values = bits(n, mask);
      const { pairs, remaining } = stackPorts(values);
      const lit = values.filter(Boolean).length;
      assert.equal(pairs.length, Math.min(lit, n - lit));
      assert.ok(pairs.every(([a, b]) => values[a] === 1 && values[b] === 0));
      assert.ok(remaining.every((i) => values[i] === Number(lit > n / 2)));
      assert.deepEqual([...pairs.flat(), ...remaining].sort(), [...values.keys()]);
    }
  }
});

test("missing, diagonal and wrapped slots never acquire a connector", () => {
  const area = neighborhood(6, "both", 3);
  const before = area.stacks.map(() => [1, 0, 1, 0]);
  const after = before.map((values) => values.map((v) => 1 - v));
  const tap = { ...area, before, after };
  assert.deepEqual(routeTap({ ...tap, changedIndices: [] }), { bulbs: [], edges: [], local: [] });
  const { edges } = routeTap({ ...tap, changedIndices: [3, 2, 7, 4] });
  assert.deepEqual(edges.map((edge) => edge.slot), [4]);
});

test("all folded neighborhoods factor into legal hub/neighbor routes, up to 20 changing bulbs", () => {
  // Each trunk depends only on its two stacks. Evaluate every binary pair
  // in every direction. The only all-stack predicate (uniform) is exercised
  // separately on complete neighborhoods. This avoids millions of allocations.
  let coverage = 0;
  const profiles = new Set();
  const checkedEdges = new Set();
  for (let size = 4; size <= 8; size++) {
    for (const layout of ["vertical", "horizontal", "both"]) {
      for (const slot of getLayout(layout, size).stacks.keys()) {
        const area = neighborhood(size, layout, slot);
        const layers = area.changedIndices.map((i) => area.stacks[i].length);
        const widths = layers.map((n) => 2 ** n);
        profiles.add(layers.join(""));
        coverage += widths.reduce((n, m) => n * m);
        for (const polarity of [0, 1]) {
          const { bulbs } = route(area, widths.map((w) => (w - 1) * polarity));
          for (const bulb of bulbs) {
            const { x, y, r, row, col } = position(bulb.slot, bulb.layer, area);
            assert.ok(row >= size - area.rows && row < size && col >= size - area.columns && col < size);
            assert.ok(Math.abs(x) + r <= 0.5 && Math.abs(y) + r <= 0.5);
            if (bulb.center) assert.equal(bulb.kind, polarity ? "sink" : "birth");
          }
        }
        for (let i = 1; i < layers.length; i++) {
          const other = area.changedIndices[i];
          const key = [layers[0], layers[i], other % area.columns - slot % area.columns,
            Math.sign(Math.floor(other / area.columns) - Math.floor(slot / area.columns))].join("/");
          if (checkedEdges.has(key)) continue;
          checkedEdges.add(key);
          for (let hub = 0; hub < widths[0]; hub++) {
            for (let arm = 0; arm < widths[i]; arm++) {
              const masks = [hub];
              masks[i] = arm;
              route(area, masks);
            }
          }
        }
      }
    }
  }
  assert.equal(profiles.size, 26);
  assert.ok(profiles.has("44444"));
  assert.equal(coverage, 8067776);
});

test("sampled four-layer fields are finite and reversals retain their spatial shape", () => {
  const area = neighborhood(8, "both", 5);
  let seed = 23;
  for (let i = 0; i < 12; i++) {
    const masks = area.changedIndices.map(() => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed >>> 28;
    });
    const { bulbs } = route(area, masks);
    const reverse = route(area, masks.map((value) => value ^ 15)).bulbs;
    for (const variant of VARIANTS.keys()) {
      for (const [j, bulb] of bulbs.entries()) {
        checkField(bulb, 16, variant);
        const first = startField(bulb, 16, variant);
        const current = sampleField(first, 225);
        const retarget = startField(reverse[j], 16, variant, current);
        assert.deepEqual(sampleField(retarget, 0), current);
        assert.ok(sampleField(retarget, 125).every(bounded));
        assert.ok(sampleField(retarget, 500).every((v) => v === bulb.from));
      }
    }
  }
});

test("incoming light advances from the shared edge while draining light leaves that edge last", () => {
  const area = neighborhood(3, "none", 4);
  for (const polarity of [0, 1]) {
    const { bulbs } = route(area, [1 - polarity, polarity, polarity, polarity, polarity]);
    for (const variant of VARIANTS.keys()) {
      for (const bulb of bulbs.slice(1)) {
        const [[x, y]] = bulb.ports;
        const map = arrival(bulb, 17, variant);
        const middle = 8 * 17 + 8;
        const step = 7 * (17 * y + x);
        const first = bulb.to ? step : -step;
        assert.ok(map[middle + first] < map[middle] && map[middle] < map[middle - first]);
      }
    }
  }
});

test("the shared neck fades at both ends and a smoothed junction is continuous", () => {
  assert.deepEqual([0, 40, 150, 280, 395, 500].map(neckStrength), [0, 0, 1, 1, 0, 0]);
  for (let t = 0; t <= 500; t++) assert.ok(bounded(neckStrength(t)));
  for (const { merge } of VARIANTS) {
    assert.equal(smin(0, 1, merge), 0);
    assert.equal(smin(1, 1, merge), 1 - merge / 4);
    let last = 0;
    for (let i = 0; i <= 1000; i++) {
      const value = smin(i / 1000, 1 - i / 1000, merge);
      assert.ok(Math.abs(value - last) < 0.00101);
      last = value;
    }
  }
});
