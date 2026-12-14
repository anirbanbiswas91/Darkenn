import assert from "node:assert/strict";
import test from "node:test";
import { playInkTransition, resetInkTransition } from "../src/inkTransition.js";

function winScreen(t, mobile = false) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const classes = new Set();
  const overlay = {
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
  };
  const layer = {
    dataset: {}, setAttribute() {},
    animate: () => ({ finished: Promise.resolve() }),
  };
  const svg = { style: {}, querySelectorAll: () => [layer] };
  const screen = {
    reduced: false,
    bloom: () => mobile ? classes.has("is-active") : svg.style.visibility === "visible",
    tick: (ms) => t.mock.timers.tick(ms),
  };
  globalThis.window = {
    innerWidth: 1024, innerHeight: 768,
    matchMedia: (query) => ({ matches: query.includes("reduced-motion") ? screen.reduced : mobile }),
  };
  globalThis.document = {
    body: overlay,
    querySelector: (selector) => selector === "#ink-overlay-fast" ? overlay : svg,
  };
  t.after(() => {
    resetInkTransition();
    delete globalThis.document;
    delete globalThis.window;
  });
  return screen;
}

for (const [device, modalDelay] of [["desktop", 500], ["mobile", 576]]) {
  test(device + " ink overlaps the final drain after its head start", (t) => {
    const screen = winScreen(t, device === "mobile");
    const show = t.mock.fn();
    playInkTransition(show, 180);
    screen.tick(179);
    assert.equal(screen.bloom(), false);
    screen.tick(1);
    assert.equal(screen.bloom(), true);
    screen.tick(modalDelay - 1);
    assert.equal(show.mock.callCount(), 0);
    screen.tick(1);
    assert.equal(show.mock.callCount(), 1);
  });
}

test("ink uses only the remaining delay and a reset cancels both phases", (t) => {
  const screen = winScreen(t);
  const show = t.mock.fn();
  playInkTransition(show, 180);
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

test("reduced motion skips the delay and bloom, even if enabled during the drain", (t) => {
  const screen = winScreen(t);
  const show = t.mock.fn();
  playInkTransition(show, 180);
  screen.reduced = true;
  screen.tick(180);
  assert.equal(show.mock.callCount(), 1);
  playInkTransition(show, 180);
  assert.equal(show.mock.callCount(), 2);
  assert.equal(screen.bloom(), false);
});
