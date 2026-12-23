import assert from "node:assert/strict";
import test from "node:test";
import { playInkTransition, resetInkTransition } from "../src/inkTransition.js";

function winScreen(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const classes = new Set();
  const overlay = {
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
  };
  const screen = {
    reduced: false,
    bloom: () => classes.has("is-active"),
    tick: (ms) => t.mock.timers.tick(ms),
  };
  globalThis.window = { matchMedia: () => ({ get matches() { return screen.reduced; } }) };
  globalThis.document = {
    querySelector: (selector) => selector === "#ink-overlay" ? overlay : null,
  };
  t.after(() => {
    resetInkTransition();
    delete globalThis.document;
    delete globalThis.window;
  });
  return screen;
}

test("a solve drains once, then holds one backdrop and one dialog until reset", (t) => {
  const screen = winScreen(t);
  const show = t.mock.fn();
  playInkTransition(show, 450);
  screen.tick(449);
  playInkTransition(assert.fail);
  assert.equal(screen.bloom(), false);
  screen.tick(1);
  assert.equal(screen.bloom(), true);
  screen.tick(279);
  assert.equal(show.mock.callCount(), 0);
  screen.tick(1);
  playInkTransition(assert.fail);
  screen.tick(2500);
  assert.equal(show.mock.callCount(), 1);
  assert.equal(screen.bloom(), true);

  resetInkTransition();
  assert.equal(screen.bloom(), false);
  playInkTransition(show);
  screen.tick(280);
  assert.equal(show.mock.callCount(), 2);
});

test("ink uses only the remaining delay and a reset cancels both phases", (t) => {
  const screen = winScreen(t);
  const show = t.mock.fn();
  playInkTransition(show, 450);
  screen.tick(50);
  resetInkTransition();
  screen.tick(800);
  assert.equal(screen.bloom(), false);
  playInkTransition(show, 41.5);
  screen.tick(41);
  assert.equal(screen.bloom(), false);
  screen.tick(1);
  assert.equal(screen.bloom(), true);
  resetInkTransition();
  screen.tick(800);
  assert.equal(show.mock.callCount(), 0);
  playInkTransition(show, 0);
  assert.equal(screen.bloom(), true);
});

test("reduced motion immediately shows the dialog with a static backdrop, even if enabled during the drain", (t) => {
  const screen = winScreen(t);
  const show = t.mock.fn();
  playInkTransition(show, 450);
  screen.reduced = true;
  screen.tick(450);
  assert.equal(show.mock.callCount(), 1);
  assert.equal(screen.bloom(), true);
  resetInkTransition();
  playInkTransition(show, 450);
  assert.equal(show.mock.callCount(), 2);
  assert.equal(screen.bloom(), true);
});
