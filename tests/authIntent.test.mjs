import test from "node:test";
import assert from "node:assert/strict";

import {
  AUTH_INTENT_STORAGE_KEY,
  consumeAuthIntent,
  createAuthIntent,
  loadAuthIntent,
  sanitizeReturnPath,
  saveAuthIntent,
} from "../src/authIntent.js";

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

test("Daily auth intent contains only bracket and internal return data", () => {
  assert.deepEqual(
    createAuthIntent({
      mode: "daily",
      gridSize: 5,
      ruleset: "full-light",
      date: null,
      returnPath: "/index.html?code=secret",
      board: [1, 0, 1],
      leaderboardEligible: true,
    }),
    {
      mode: "daily",
      gridSize: 5,
      ruleset: "full-light",
      date: null,
      returnPath: "/index.html",
    },
  );
});

test("invalid or ineligible Daily brackets are rejected", () => {
  assert.equal(createAuthIntent({
    mode: "casual",
    gridSize: 5,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  }), null);
  assert.equal(createAuthIntent({
    mode: "daily",
    gridSize: 3,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  }), null);
  assert.equal(createAuthIntent({
    mode: "daily",
    gridSize: 4,
    difficulty: "easy",
    returnPath: "/",
  }), null);
});

test("return paths cannot leave Darkenn", () => {
  assert.equal(sanitizeReturnPath("/"), "/");
  assert.equal(sanitizeReturnPath("/index.html?code=value"), "/index.html");
  assert.equal(sanitizeReturnPath("https://attacker.example/steal"), "/");
  assert.equal(sanitizeReturnPath("//attacker.example/steal"), "/");
  assert.equal(sanitizeReturnPath("/admin"), "/");
});

test("ranked auth intent restores the selected Half Light size without attempt data", () => {
  const input = { mode: "daily", ruleset: "half-light", date: "2026-12-08", gridSize: 8,
    board: [1], attemptId: "private", returnPath: "/index.html?code=private" };
  const storage = createMemoryStorage();
  assert.equal(saveAuthIntent(storage, input), true);
  assert.deepEqual(consumeAuthIntent(storage), { mode: "daily", ruleset: "half-light", date: "2026-12-08",
    gridSize: 8, returnPath: "/index.html" });
  assert.equal(createAuthIntent({ ...input, gridSize: 9 }), null);
  assert.equal(createAuthIntent({ ...input, ruleset: "full-light" }), null);
  assert.equal(createAuthIntent({ ...input, ruleset: "full-light", gridSize: 7 }).gridSize, 7);
});

test("saved intent is consumed exactly once", () => {
  const storage = createMemoryStorage();
  const intent = {
    mode: "daily",
    gridSize: 6,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
    board: [1, 0, 1],
    leaderboardEligible: true,
  };

  assert.equal(saveAuthIntent(storage, intent), true);
  const safeIntent = {
    mode: "daily",
    gridSize: 6,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  };
  assert.deepEqual(loadAuthIntent(storage), safeIntent);
  assert.deepEqual(consumeAuthIntent(storage), safeIntent);
  assert.equal(storage.getItem(AUTH_INTENT_STORAGE_KEY), null);
  assert.equal(consumeAuthIntent(storage), null);
});

test("malformed intent fails closed", () => {
  const storage = createMemoryStorage();
  storage.setItem(AUTH_INTENT_STORAGE_KEY, "{not-json");

  assert.equal(loadAuthIntent(storage), null);
  assert.equal(consumeAuthIntent(storage), null);
});
