import assert from "node:assert/strict";
import test from "node:test";
import { createLiquidLight } from "../src/liquidLight.js";
import { getAffectedStacks, getLayout, toggleStack } from "../src/foldGeometry.js";
import { createRankedDailyGame } from "../src/rankedDailyGame.js";
import { createInitialState } from "../src/state.js";

const noop = () => {};
const gradient = () => ({ addColorStop: noop });

function events() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
    emit(type) { listeners.get(type)?.({ type, matches: this.matches }); },
  };
}

// Drive the game renderer with projected engine taps and a deterministic clock.
// Only the browser drawing primitives are inert.
function setup({ size = 5, orientation = "none", half = orientation !== "none", context = true } = {}) {
  let now = 0, serial = 0;
  const frames = new Map();
  const motion = { ...events(), matches: false };
  const drawing = {
    images: 0, strokes: 0, fills: 0,
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: gradient, createRadialGradient: gradient,
    beginPath: noop, moveTo: noop, lineTo: noop, bezierCurveTo: noop,
    save: noop, restore: noop, setTransform: noop, translate: noop, rotate: noop,
    fillRect: noop, clearRect: noop, putImageData: noop,
    drawImage() { this.images++; },
    fill() { this.fills++; },
    stroke() { this.strokes++; },
  };
  const win = {
    ...events(), devicePixelRatio: 3, matchMedia: () => motion,
    performance: { now: () => now },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  const doc = {
    ...events(), defaultView: win, hidden: false,
    createElement(tag) {
      assert.equal(tag, "canvas");
      return {
        attributes: {}, style: {}, hidden: false, getContext: () => context ? drawing : null,
        setAttribute(key, value) { this.attributes[key] = value; },
        remove() {
          board.children = board.children.filter((el) => el !== this);
          this.parentNode = null;
        },
      };
    },
  };
  const { columns, rows, stacks } = getLayout(orientation, size);
  const tiles = stacks.map(() => ({
    attributes: {}, style: { setProperty: noop, removeProperty: noop },
    setAttribute(key, value) { this.attributes[key] = value; },
    removeAttribute(key) { delete this.attributes[key]; },
  }));
  const board = {
    ownerDocument: doc, children: [...tiles], width: 500,
    append(el) { this.children.push(el); el.parentNode = this; },
    getBoundingClientRect() { return { width: this.width, height: this.width }; },
  };
  const controller = createLiquidLight(board);
  let lights = Array.from({ length: size ** 2 }, (_, i) => i % 2);
  function render(tap = null, boardLights = lights) {
    const values = stacks.map((stack) => stack.map((i) => boardLights[i]));
    controller.reconcile({ tiles, values, size, columns, rows, half, folded: orientation !== "none" }, tap);
  }
  function tap(clickedIndex, local = true) {
    const changedIndices = getAffectedStacks(clickedIndex, orientation, size);
    lights = toggleStack(lights, clickedIndex, orientation);
    render(local ? { clickedIndex, changedIndices } : null);
    return changedIndices;
  }
  function tick(ms) {
    now += ms;
    const pending = [...frames.values()];
    frames.clear();
    for (const fn of pending) fn(now);
  }
  const marked = () => tiles.flatMap((tile, i) => "data-wave" in tile.attributes ? [i] : []);
  function idle() {
    assert.equal(frames.size, 0);
    assert.equal(board.children.filter((el) => !el.hidden).length, tiles.length);
    assert.deepEqual(marked(), []);
    assert.equal(controller.getWinLeadTime(), 0);
  }
  render();
  return { board, tiles, win, doc, motion, controller, frames, drawing, tap, render, tick, marked, idle };
}

test("all five layouts draw the folded connector above the bulbs with identical timing", () => {
  for (const orientation of [null, "none", "vertical", "horizontal", "both"]) {
    const run = setup({ size: 7, half: orientation !== null, orientation: orientation ?? "none" });
    const { columns } = getLayout(orientation ?? "none", 7);
    run.tap(columns + 1);
    run.tick(31.5);
    assert.equal(run.drawing.strokes, 0);
    run.tick(1);
    // Each mark has a core and two progressively softer bands.
    assert.equal(run.drawing.strokes, 4 * 3);
    const calls = [];
    run.drawing.drawImage = () => calls.push("bulb");
    run.drawing.stroke = () => calls.push("stroke");
    run.tick(192.5);
    assert.ok(calls.includes("bulb"));
    assert.deepEqual(calls.slice(calls.indexOf("stroke")), Array(4 * 2 * 3).fill("stroke"));
    assert.equal(run.drawing.fills, 0);
    run.tick(224);
    assert.equal(run.marked().length, 5);
    run.tick(1);
    run.idle();
  }
});

test("folded stacks share one directional line and glow per neighbor without internal lines", () => {
  for (const [slot, neighbors] of [[3, 2], [7, 3], [5, 4]]) {
    const run = setup({ size: 8, orientation: "both" });
    run.tap(slot);
    run.tick(166.5);
    assert.equal(run.marked().length, neighbors + 1);
    assert.equal(run.drawing.strokes, neighbors * 2 * 3);
    assert.equal(run.drawing.fills, 0);
    run.tick(283.5);
    run.idle();
  }
});

test("an optimistic tap survives an equivalent acknowledgement without restarting either clock", () => {
  const run = setup();
  run.idle();
  const changed = run.tap(12);
  assert.equal(run.controller.getWinLeadTime(), 450);
  run.tick(60);
  const canvas = run.board.children.at(-1);
  assert.equal(canvas.attributes["aria-hidden"], "true");
  assert.deepEqual(run.marked(), changed.sort((a, b) => a - b));
  assert.ok(run.drawing.images > 0);
  assert.equal(run.drawing.strokes, 4 * 3, "the lines appear first");
  run.render();
  assert.equal(run.board.children.at(-1), canvas);
  assert.equal(run.frames.size, 1);
  assert.equal(run.controller.getWinLeadTime(), 390);
  run.tick(165);
  assert.equal(run.drawing.strokes, 4 * 3 + 4 * 2 * 3, "the seam glows join the lines");
  assert.equal(run.controller.getWinLeadTime(), 225);
  run.tick(226);
  run.idle();
});

test("a corrected snapshot settles immediately and an old callback cannot replace a new tap", () => {
  const run = setup();
  run.tap(0);
  run.tick(80);
  const [stale] = run.frames.values();
  // The server replaced the projected position without accepting a new tap.
  run.tap(0, false);
  run.idle();
  run.tap(24);
  run.tick(30);
  const marked = run.marked();
  assert.equal(marked.length, 3);
  stale(900);
  assert.equal(run.frames.size, 1);
  assert.deepEqual(run.marked(), marked);
  run.tick(450);
  run.idle();
});

test("ranked wins wait for confirmation and use only the remaining drain time", async () => {
  for (const ruleset of ["full-light", "half-light"]) {
    for (const latency of [60, 200, 520]) {
      const run = setup({ size: 4, half: ruleset === "half-light" });
      const state = { ...createInitialState(), gameMode: "daily", ruleset, authStatus: "signed-in",
        authUserId: "player", profileStatus: "ready" };
      const challenge = { id: "fixture", date: "2026-12-13", ruleset, size: 4, generatorVersion: "test" };
      const dark = Array(16).fill(0);
      const attempt = { id: "attempt", status: "running", board: toggleStack(dark, 0, "none"),
        moves: 0, nextSequence: 0, orientation: "none" };
      const receipt = Promise.withResolvers();
      const wins = [], times = [];
      const daily = createRankedDailyGame({
        state, reset: run.controller.cancel, sound: noop, message: assert.fail, onResult: noop,
        clock: { start: noop, stop: (seconds) => times.push(seconds) },
        async request(action) {
          if (action === "status") return { ok: true, challenge, rankedOpen: true };
          if (action === "start") return { ok: true, challenge, attempt };
          assert.equal(action, "append");
          return receipt.promise;
        },
        render(tap) {
          if (state.dailyStatus === "idle") run.controller.cancel();
          else run.render(tap, state.board);
        },
        win() { wins.push(run.controller.getWinLeadTime()); },
      });
      daily.enter();
      await daily.refresh();
      run.idle();
      await daily.start();
      daily.act({ type: "tap", index: 0 });
      assert.equal(state.moves, 1);
      assert.deepEqual(state.board, dark);
      assert.equal(run.marked().length, 3);
      run.tick(latency);
      assert.deepEqual(wins, []);
      receipt.resolve({ ok: true, attempt: { ...attempt, status: "solved", board: dark,
        moves: 1, nextSequence: 1, elapsedMs: 1234 } });
      await new Promise((resolve) => setImmediate(resolve));
      assert.deepEqual(times, [1.234]);
      assert.deepEqual(wins, [Math.max(0, 450 - latency)]);
      run.tick(450);
      run.idle();
      daily.close();
    }
  }
});

test("100 taps across all layouts and six speeds never queue animation frames", () => {
  for (const orientation of [null, "none", "vertical", "horizontal", "both"]) {
    for (const interval of [50, 100, 150, 250, 400, 500]) {
      const run = setup({ size: 7, half: orientation !== null, orientation: orientation ?? "none" });
      const last = run.tiles.length - 1;
      const path = [0, 0, 1, last, last - 1, 0, 1, 2];
      for (let i = 0; i < 100; i++) {
        const index = i < 32 ? path[i % path.length] : (i * 17) % run.tiles.length;
        const changed = run.tap(index);
        assert.ok(changed.every((slot) => run.marked().includes(slot)));
        assert.equal(run.frames.size, 1);
        assert.equal(run.board.children.length, run.tiles.length + 1);
        run.tick(interval);
      }
      run.tick(450);
      run.idle();
    }
  }
});

test("resize updates geometry, while covering or replacing a board forgets its projection", () => {
  const run = setup();
  run.tap(12);
  run.tick(80);
  run.board.width = 320;
  run.controller.invalidateLayout();
  run.tick(40);
  assert.equal(run.board.children.at(-1).width, 640);
  run.controller.cancel();
  run.idle();
  run.tap(12);
  run.idle();
});

test("motion preference changes, backgrounding and disposal release transient resources", () => {
  const run = setup();
  run.tap(12);
  run.tick(50);
  run.motion.matches = true;
  run.motion.emit("change");
  run.idle();
  run.tap(12);
  run.idle();
  run.motion.matches = false;
  run.motion.emit("change");
  run.render();
  run.tap(12);
  run.tick(50);
  assert.equal(run.frames.size, 1);
  run.doc.hidden = true;
  run.doc.emit("visibilitychange");
  run.idle();
  run.doc.hidden = false;
  run.doc.emit("visibilitychange");
  run.render();
  run.tap(12);
  run.tick(50);
  run.controller.dispose();
  run.idle();
  for (const target of [run.win, run.doc, run.motion]) assert.equal(target.listeners.size, 0);
});

test("missing Canvas 2D leaves the native board visible without a win delay", () => {
  const run = setup({ context: false });
  run.tap(12);
  run.tick(40);
  run.idle();
});
