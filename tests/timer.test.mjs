import test from "node:test";
import assert from "node:assert/strict";

import { createTimer, formatTime, formatTimeMs } from "../src/timer.js";

function createTimerHarness() {
  let nowMs = 0;
  let nextIntervalId = 1;
  const callbacks = new Map();
  let scheduleCount = 0;

  const timer = createTimer({
    now: () => nowMs,
    setIntervalFn(callback) {
      const id = nextIntervalId;
      nextIntervalId += 1;
      scheduleCount += 1;
      callbacks.set(id, callback);
      return id;
    },
    clearIntervalFn(id) {
      callbacks.delete(id);
    },
  });

  return {
    timer,
    advance(ms) {
      nowMs += ms;
    },
    tick() {
      callbacks.forEach((callback) => callback());
    },
    get scheduleCount() {
      return scheduleCount;
    },
    get activeIntervals() {
      return callbacks.size;
    },
  };
}

test("timer remains at zero until the reveal boundary starts it", () => {
  const harness = createTimerHarness();

  harness.advance(5000);

  assert.equal(harness.timer.isRunning(), false);
  assert.equal(harness.timer.getMs(), 0);
  assert.equal(harness.timer.getSeconds(), 0);
});

test("timer starts only once and reports performance elapsed time", () => {
  const harness = createTimerHarness();
  let ticks = 0;

  assert.equal(harness.timer.start(() => {
    ticks += 1;
  }), true);
  assert.equal(harness.timer.start(() => {
    ticks += 100;
  }), false);
  assert.equal(harness.scheduleCount, 1);
  assert.equal(harness.activeIntervals, 1);

  harness.advance(1549.75);
  harness.tick();

  assert.equal(harness.timer.getMs(), 1549.75);
  assert.equal(harness.timer.getSeconds(), 1);
  assert.equal(ticks, 1);
});

test("stop samples once and freezes elapsed milliseconds", () => {
  const harness = createTimerHarness();

  harness.timer.start();
  harness.advance(42370.4);
  const stoppedAt = harness.timer.stop();
  harness.advance(10000);

  assert.equal(stoppedAt, 42370.4);
  assert.equal(harness.timer.getMs(), 42370.4);
  assert.equal(harness.timer.getSeconds(), 42);
  assert.equal(harness.timer.stop(), 42370.4);
  assert.equal(harness.activeIntervals, 0);
});

test("reset stops the timer and returns elapsed time to zero", () => {
  const harness = createTimerHarness();

  harness.timer.start();
  harness.advance(5000);

  assert.equal(harness.timer.reset(), 0);
  assert.equal(harness.timer.isRunning(), false);
  assert.equal(harness.timer.getMs(), 0);
  assert.equal(harness.activeIntervals, 0);
});

test("a resumed timer excludes the milliseconds it spent paused", () => {
  const harness = createTimerHarness();
  harness.timer.start();
  harness.advance(1750);
  const elapsedMs = harness.timer.stop();
  harness.advance(30000);

  harness.timer.start(null, elapsedMs);
  harness.advance(1400);
  assert.equal(harness.timer.stop(), 3150);
  assert.equal(harness.timer.getSeconds(), 3);
});

test("formatTime and formatTimeMs clamp negatives and format multi-hour sessions cleanly", () => {
  assert.equal(formatTime(-5), "00:00");
  assert.equal(formatTime(Number.NaN), "00:00");
  assert.equal(formatTime(0), "00:00");
  assert.equal(formatTime(3599), "59:59");
  assert.equal(formatTime(3600), "1:00:00");
  assert.equal(formatTime(3661), "1:01:01");
  assert.equal(formatTimeMs(-50), "0.00s");
  assert.equal(formatTimeMs(Number.NaN), "0.00s");
  assert.equal(formatTimeMs(18420), "18.42s");
});
