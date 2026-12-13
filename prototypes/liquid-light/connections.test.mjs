import test from "node:test";
import assert from "node:assert/strict";
import { connections, drawConnections } from "./connections.js";
import { createExample, tapExample } from "./examples.js";

const styles = ["pulse", "flow", "glow", "combined"];

test("all 256 folded positions connect once to each visible orthogonal neighbor", () => {
  const counts = { 2: 0, 3: 0, 4: 0 };
  for (let size = 4; size <= 8; size++) {
    for (const layout of ["vertical", "horizontal", "both"]) {
      const model = createExample({ size, layout, scenario: "mixed" });
      const { rows, columns, stacks } = model;
      for (const center of stacks.keys()) {
        const change = tapExample(model, center);
        const x = center % columns, y = Math.floor(center / columns);
        const expected = [[0, -1], [0, 1], [-1, 0], [1, 0]]
          .filter(([dx, dy]) => x + dx >= 0 && x + dx < columns && y + dy >= 0 && y + dy < rows)
          .map(([dx, dy]) => ({ center, slot: center + dy * columns + dx, dx, dy }));
        counts[expected.length]++;
        for (const style of styles) {
          const edges = connections(change, style);
          const where = [size, layout, center, style].join(" ");
          assert.deepEqual(edges.map(({ center, slot, dx, dy }) => ({ center, slot, dx, dy })), expected, where);
          for (const { slot, direction } of edges) {
            const lit = stacks[slot].filter((index) => model.board[index]).length;
            const flow = Math.sign(stacks[slot].length - 2 * lit);
            assert.equal(direction, { pulse: 1, flow, glow: 0, combined: flow }[style], where);
          }
        }
      }
    }
  }
  assert.deepEqual(counts, { 2: 60, 3: 128, 4: 68 });
});

// Record one mark per gradient, grouping the ribbon's soft skirt and bright core.
function sampleEdge(link, time, stop) {
  const { center, dx, dy } = link;
  const marks = [], stack = [];
  let x = 0, y = 0, angle = 0;
  const ctx = {
    save() { stack.push([x, y, angle]); },
    restore() { [x, y, angle] = stack.pop(); },
    rotate(radians) { angle += radians; },
    translate(u, v) {
      x += u * Math.cos(angle) - v * Math.sin(angle);
      y += u * Math.sin(angle) + v * Math.cos(angle);
    },
    createLinearGradient() {
      const alignment = Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle));
      assert.ok(alignment < 1e-6 || alignment > 1 - 1e-6);
      marks.push({ kind: alignment < 1e-6 ? "glow" : "flow", x, y, alpha: 0 });
      return { addColorStop() {} };
    },
    beginPath() {}, moveTo() {}, lineTo() {},
    stroke() { marks.at(-1).alpha = Math.max(marks.at(-1).alpha, this.globalAlpha); },
  };
  // Position the shared edge at the origin.
  const points = { [center]: [{ cx: -24 * dx, cy: -24 * dy }] };
  drawConnections({ ctx, points, cell: 48, connection: "combined" }, { links: [link], start: 0, stop }, time);
  return marks.filter(({ alpha }) => alpha > 0);
}

test("the final corner tap sends light left and pulls it up, keeping both edge glows centered", () => {
  const model = createExample({ size: 8, layout: "both", scenario: "corner" });
  const tap = tapExample(model, model.slot);
  const links = connections(tap, "combined");
  const reversed = connections(tapExample(tap.next, model.slot), "combined");
  const kinds = (marks) => marks.map(({ kind }) => kind).sort();
  assert.equal(links.length, 2);
  for (const link of links) {
    const early = sampleEdge(link, 100), overlap = sampleEdge(link, 220), late = sampleEdge(link, 315);
    assert.deepEqual(sampleEdge(link, 0), []);
    assert.deepEqual(kinds(early), ["flow"]);
    assert.deepEqual(kinds(overlap), ["flow", "glow"]);
    assert.deepEqual(kinds(late), ["flow", "glow"]);
    const distance = ({ x, y }) => x * link.dx + y * link.dy;
    assert.equal(link.direction, link.dx === -1 ? 1 : -1);
    assert.ok(distance(early[0]) * link.direction < 0);
    assert.ok(distance(late[0]) * link.direction > 0);
    const reverse = reversed.find(({ slot }) => slot === link.slot);
    assert.ok(distance(sampleEdge(reverse, 100)[0]) * link.direction > 0);
    for (const { x, y } of [...overlap, ...late].filter(({ kind }) => kind === "glow")) {
      assert.ok(Math.hypot(x, y) < 1e-6);
    }
    assert.deepEqual(sampleEdge(link, 395), []);

    const fading = sampleEdge(link, 215, 185);
    assert.deepEqual(kinds(fading), ["flow", "glow"]);
    sampleEdge(link, 185).forEach(({ x, y, alpha }, i) => {
      assert.equal(fading[i].x, x);
      assert.equal(fading[i].y, y);
      assert.ok(fading[i].alpha < alpha);
    });
    assert.deepEqual(sampleEdge(link, 245, 185), []);
  }
});

test("a balanced four-layer neighbor shimmers in place as the shared border glows", () => {
  const model = createExample({ size: 7, layout: "both", scenario: "mixed" });
  const links = connections(tapExample(model, model.slot), "combined");
  assert.equal(links.length, 4);
  for (const link of links) {
    assert.equal(link.direction, 0);
    const [bright, glow] = sampleEdge(link, 135);
    const [dim] = sampleEdge(link, 205);
    assert.equal(glow.kind, "glow");
    assert.ok(bright.alpha > dim.alpha);
    for (const mark of [bright, dim, glow]) assert.ok(Math.hypot(mark.x, mark.y) < 1e-6);
  }
});

test("direction depends on a neighbor's net light change, including balanced layers and odd centers", () => {
  const model = createExample({ size: 5, layout: "both", scenario: "mixed" });
  // Slot 1 borders the single fixed corner, a two-layer stack and a four-layer stack.
  for (const slot of [0, 2, 4]) {
    const indices = model.stacks[slot];
    for (let bits = 0; bits < 2 ** indices.length; bits++) {
      const board = model.board.slice();
      indices.forEach((index, i) => { board[index] = (bits >> i) & 1; });
      const change = tapExample({ ...model, board }, 1);
      const edge = connections(change, "flow").find((link) => link.slot === slot);
      const count = (values) => values.filter(Boolean).length;
      assert.equal(edge.direction, Math.sign(count(change.after[slot]) - count(change.before[slot])));
    }
  }
});

test("connections skip the center, wrapped rows, diagonals and omitted neighbors", () => {
  const model = createExample({ size: 8, layout: "both", scenario: "mixed" });
  const change = tapExample(model, 3);
  for (const style of styles) {
    const edges = connections({ ...change, changedIndices: [3, 4, 6, 7] }, style);
    assert.deepEqual(edges.map(({ slot }) => slot), [7]);
  }
});
