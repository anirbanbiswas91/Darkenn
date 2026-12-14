import test from "node:test";
import assert from "node:assert/strict";
import { createExample, project, stressSlot, tapExample } from "./examples.js";
import { View } from "./renderer.js";
import { VARIANTS } from "./field.js";
import { toggleStack } from "../../src/foldGeometry.js";
import { toggleCellAndNeighbours } from "../../src/board.js";

// Keep the canvas API inert so these exercise the actual View state machine
// independently of GPU speed and browser frame scheduling.
const noop = () => {};
const gradient = { addColorStop: noop };
const canvas = {
  createImageData: (n) => ({ data: new Uint8ClampedArray(4 * n * n) }),
  createLinearGradient: () => gradient, createRadialGradient: () => gradient,
  fillRect: noop, putImageData: noop, clearRect: noop, drawImage: noop, translate: noop,
  rotate: noop, moveTo: noop, lineTo: noop, stroke: noop, bezierCurveTo: noop, beginPath: noop, arc: noop, rect: noop,
  save: noop, restore: noop, clip: noop, setTransform: noop, fill: noop,
};

function element() {
  return {
    style: { removeProperty: noop, setProperty: noop },
    dataset: {}, children: [], attributes: {}, width: 240,
    classList: Object.assign(new Set(), {
      remove(value) { this.delete(value); },
      toggle(value, enabled) { if (enabled) this.add(value); else this.delete(value); },
    }),
    setAttribute(key, value) { this.attributes[key] = value; },
    replaceChildren(...children) { this.children = children; },
    append(child) { this.children.push(child); },
    getBoundingClientRect() { return { width: this.width }; },
    getContext: () => canvas,
  };
}
globalThis.document = { createElement: element };
globalThis.window = { devicePixelRatio: 3 };

function checkRest(view, model) {
  assert.equal(view.fields.size, 0);
  assert.equal(view.flows.length, 0);
  const visible = view.tiles.map((tile) => {
    assert.ok(!tile.classList.has("settling"));
    return tile.children.length ? tile.children.map((child) => Number(child.dataset.lit === "true"))
      : [Number(tile.classList.has("is-on"))];
  });
  assert.deepEqual(visible, project(model));
}

for (const spacing of [50, 100, 150, 250, 400, 500]) {
  test("100 consecutive taps at " + spacing + " ms retain every move and settle to the engine board", () => {
    for (const [i, layout] of ["full", "none", "vertical", "horizontal", "both"].entries()) {
      const anchor = createExample({ layout, size: [7, 5, 6, 7, 8][i], scenario: "mixed" });
      const view = new View(element(), anchor, i % VARIANTS.length);
      for (const pattern of ["repeat", "adjacent", "circle", "distant", "random"]) {
        let current = anchor;
        let expected = anchor.board;
        view.cancel(project(anchor));
        for (let step = 0; step < 100; step++) {
          const now = step * spacing;
          const slot = stressSlot(anchor, pattern, step);
          const change = tapExample(current, slot);
          view.transition(change, now);
          current = change.next;
          expected = anchor.half ? toggleStack(expected, slot, anchor.orientation)
            : toggleCellAndNeighbours(expected, slot, anchor.size);
          assert.deepEqual(current.board, expected);
          assert.deepEqual(view.values, project(current));
          assert.ok(view.fields.size <= anchor.size ** 2);
          const pressed = change.after[slot];
          const count = pressed.filter(Boolean).length;
          assert.equal(view.tiles[slot].attributes["aria-pressed"],
            count && count < pressed.length ? "mixed" : String(!!count));
          view.paint(now + spacing * 0.8);
          // Independent taps may each keep a bridge for its full 395 ms.
          assert.ok(view.flows.length <= Math.ceil(395 / spacing));
          assert.ok(view.flows.every((flow) => flow.stop == null || now + spacing * 0.8 - flow.stop < 60));
        }
        view.paint(100 * spacing + 500);
        checkRest(view, current);
      }
    }
  });
}

test("interruption preserves distant fields, resize caps density, reset cancels all work", () => {
  const start = createExample({ layout: "full", size: 7, scenario: "inward" });
  const grid = element();
  const view = new View(grid, start, 0);
  view.cancel(project(start));
  const first = tapExample(start, 0);
  view.transition(first, 0);
  view.paint(155);
  const original = view.fields.get(0);
  const distant = tapExample(first.next, 48);
  view.transition(distant, 155);
  assert.equal(view.fields.get(0), original);
  grid.width = 350;
  view.invalidateLayout();
  assert.equal(view.canvas.width, 700);
  view.paint(230);
  const sampled = original.light.slice();
  const reverse = tapExample(distant.next, 0);
  view.transition(reverse, 230);
  assert.deepEqual(view.fields.get(0).initial, sampled);
  view.paint(290);
  assert.ok(view.flows.every((flow) => flow.stop == null));
  view.cancel(project(start));
  view.paint(900);
  checkRest(view, start);
});

// Count each gradient once. Lines point toward the tapped cell and the
// shared-edge glow is perpendicular to that direction.
function flatMarks(view, time) {
  const marks = new Set(), stack = [];
  let x = 0, y = 0, angle = 0;
  view.ctx = {
    ...canvas,
    save() { stack.push([x, y, angle]); },
    restore() { [x, y, angle] = stack.pop(); },
    rotate(radians) { angle += radians; },
    translate(u, v) {
      x += u * Math.cos(angle) - v * Math.sin(angle);
      y += u * Math.sin(angle) + v * Math.cos(angle);
    },
    createLinearGradient() { return { ...gradient, x, y, angle, strokes: 0 }; },
    fill() { assert.fail("unexpected legacy stream"); },
    stroke() {
      this.strokeStyle.strokes++;
      marks.add(this.strokeStyle);
    },
  };
  view.paint(time);
  const glows = [];
  for (const mark of marks) {
    const { cx, cy } = view.points[view.flows.at(-1).links[0].center][0];
    const dot = (mark.x - cx) * Math.cos(mark.angle) + (mark.y - cy) * Math.sin(mark.angle);
    if (Math.abs(dot) < 1e-6) glows.push(mark);
  }
  return { lines: marks.size - glows.length, glows };
}

test("both flat boards share the same line timing throughout the wave", () => {
  for (const layout of ["full", "none"]) {
    const start = createExample({ layout, size: 7, scenario: "outward" });
    const view = new View({ ...element(), width: 500 }, start, 2, false, "combined");
    view.cancel(project(start));
    view.transition(tapExample(start, start.slot), 100);
    const counts = [0, 35, 36, 75, 250, 395].map((elapsed) => {
      const { lines, glows } = flatMarks(view, 100 + elapsed);
      if (!lines) assert.equal(glows.length, 0);
      return lines;
    });
    assert.deepEqual(counts, [0, 0, 4, 4, 4, 0], layout);
  }
});

test("flat candidates light each shared seam once at corners, edges and the center", () => {
  for (const layout of ["full", "none"]) {
    const model = createExample({ layout, size: 7, scenario: "mixed" });
    const view = new View({ ...element(), width: 500 }, model, 2, false, "combined");
    for (const slot of [0, 3, 24, 48]) {
      const tap = tapExample(model, slot);
      view.cancel(tap.before);
      view.transition(tap, 0);
      const { lines, glows } = flatMarks(view, 250);
      const center = view.points[slot][0];
      const neighbors = tap.changedIndices.filter((index) => index !== slot);
      assert.equal(lines, neighbors.length);
      assert.equal(glows.length, neighbors.length);
      for (const index of neighbors) {
        const { cx, cy } = view.points[index][0];
        const x = (center.cx + cx) / 2, y = (center.cy + cy) / 2;
        const glow = glows.find((mark) => Math.hypot(mark.x - x, mark.y - y) < 1e-6);
        assert.ok(glow, layout + " missing seam " + slot + " to " + index);
        assert.equal(glow.strokes, 3);
        assert.ok(Math.abs((cx - center.cx) * Math.cos(glow.angle) + (cy - center.cy) * Math.sin(glow.angle)) < 1e-6);
      }
      view.paint(500);
      checkRest(view, tap.next);
    }
  }
});

test("a superseded Full Light tap cannot launch a late connection", () => {
  const initial = createExample({ layout: "full", size: 7, scenario: "outward" });
  const view = new View({ ...element(), width: 500 }, initial, 2, false, "combined");
  const first = tapExample(initial, initial.slot);
  view.transition(first, 0);
  view.transition(tapExample(first.next, initial.slot), 30);
  assert.deepEqual(flatMarks(view, 60), { lines: 0, glows: [] });
  const { lines, glows } = flatMarks(view, 310);
  assert.equal(lines, 4);
  assert.equal(glows.length, 4);
});

test("a missing 2D context falls back to the new static position", () => {
  const start = createExample({ layout: "both", size: 5, scenario: "win" });
  const view = new View(element(), start, 1);
  view.ctx = null;
  view.points = undefined;
  const change = tapExample(start, 0);
  view.transition(change, 20);
  checkRest(view, change.next);
});

test("changing folded connections at a paused frame keeps the interrupted light field and the tap", () => {
  const initial = createExample({ layout: "both", size: 8, scenario: "corner" });
  const view = new View(element(), initial, 2, false, "original");
  view.cancel(project(initial));
  const first = tapExample(initial, initial.slot);
  view.transition(first, 0);
  view.paint(205);
  const second = tapExample(first.next, initial.slot);
  view.transition(second, 205);
  view.paint(395);
  const snapshot = () => Array.from(view.fields.values(), (field) => field.light.slice());
  const paused = snapshot();
  assert.equal(paused.length, 12);
  for (const style of ["pulse", "flow", "glow", "original"]) {
    view.connection = style;
    view.setZoom(style === "flow");
    view.paint(395);
    assert.deepEqual(snapshot(), paused);
    assert.deepEqual(view.values, project(second.next));
    assert.equal(view.flows[0].start, 205);
    assert.equal(view.cell, style === "flow" ? 60 : 30);
  }
  view.paint(705);
  checkRest(view, initial);
});

test("refined styles draw only edge effects, even when there are local pairs", () => {
  for (const size of [5, 8]) {
    const example = createExample({ layout: "both", size, scenario: "mixed" });
    for (const style of ["glow", "pulse", "flow", "combined"]) {
      const view = new View(element(), example, 2, false, style);
      view.cancel(project(example));
      const change = tapExample(example, example.slot);
      let gradients = 0;
      view.ctx = { ...canvas, createLinearGradient() { gradients++; return gradient; } };
      view.transition(change, 0);
      view.paint(200);
      if (style === "combined") assert.equal(view.flows[0].local.length, 0);
      else assert.ok(view.flows[0].local.length > 0);
      // At this instant each directional line overlaps its own seam glow.
      assert.equal(gradients, (change.changedIndices.length - 1) * (style === "combined" ? 2 : 1));
      view.paint(500);
      checkRest(view, change.next);
    }
  }
});

test("the combined effect preserves the current wave through fast reversals and zoom", () => {
  for (const layout of ["vertical", "horizontal", "both"]) {
    const example = createExample({ layout, size: 7, scenario: "corner" });
    const final = new View(element(), example, 2, false, "combined");
    let board = example;
    const snapshot = () => Array.from(final.fields.values(), (field) => field.light.slice());
    final.cancel(project(example));
    for (let i = 0; i < 100; i++) {
      const now = i * 50 * 500 / 450;
      const tap = tapExample(board, stressSlot(example, "random", i));
      final.paint(now);
      const before = new Map(final.fields);
      final.transition(tap, now);
      for (const [key, field] of before) {
        const current = final.fields.get(key);
        if (current !== field) assert.deepEqual(current.initial, field.light);
      }
      final.paint(now + 45);
      if (i === 40) {
        const paused = snapshot();
        final.setZoom(true);
        final.paint(now + 45);
        assert.deepEqual(snapshot(), paused);
        final.setZoom(false);
      }
      assert.deepEqual(final.values, tap.after);
      board = tap.next;
    }
    final.paint(100 * 50 * 500 / 450 + 500);
    checkRest(final, board);
  }
});

test("three synchronized boards share a bulb pass, including after fast reversals", () => {
  const example = createExample({ layout: "both", size: 8, scenario: "corner" });
  const shared = { ctx: canvas, canvas: element() };
  const views = ["original", "pulse", "flow"].map((id) => new View(element(), example, 2, false, id));
  const first = tapExample(example, example.slot);
  const reverse = tapExample(first.next, example.slot);
  let copies = 0;
  for (const view of views) {
    view.ctx = { ...canvas, drawImage(source) { if (source === shared.canvas) copies++; } };
    view.cancel(project(example));
    view.transition(first, 0);
    view.paint(180, shared);
  }
  assert.equal(copies, 3);
  assert.equal(shared.ready, true);
  for (const view of views) view.transition(reverse, 212);
  const snapshot = (view) => Array.from(view.fields.values(), (field) => field.initial);
  assert.deepEqual(snapshot(views[0]), snapshot(views[1]));
  assert.deepEqual(snapshot(views[0]), snapshot(views[2]));
  for (const t of [240, 510, 712]) {
    shared.ready = false;
    for (const view of views) view.paint(t, shared);
  }
  for (const view of views) checkRest(view, example);
});
