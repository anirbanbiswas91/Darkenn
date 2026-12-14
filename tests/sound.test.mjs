import assert from "node:assert/strict";
import test from "node:test";

test("sound preferences stay functional in memory when localStorage throws", async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("SecurityError: localStorage blocked");
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });

  const sound = await import(`../src/sound.js?t=${Date.now()}`);
  assert.equal(sound.isSoundEnabled(), true);
  assert.equal(sound.toggleSound(), false);
  assert.equal(sound.isSoundEnabled(), false);
  sound.setSoundEnabled(true);
  assert.equal(sound.isSoundEnabled(), true);
});
