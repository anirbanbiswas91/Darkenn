import test from "node:test";
import assert from "node:assert/strict";

import {
  DAILY_RECORD_SCHEMA_VERSION,
  consumeDailyReveal,
  getDailyStorageKey,
  loadDailyResult,
  saveDailyResult,
} from "../src/dailyResult.js";

class MemoryStorage {
  constructor(entries = []) {
    this.values = new Map(entries);
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }
}

class WriteFailingStorage extends MemoryStorage {
  setItem() {
    throw new Error("storage unavailable");
  }
}

class ReadFailingStorage extends MemoryStorage {
  getItem() {
    throw new Error("storage unreadable");
  }
}

const identity = {
  puzzleKey: "2026-06-10",
  gridSize: 5,
  difficulty: "hard",
  generatorVersion: "daily-v1",
};

function completion(overrides = {}) {
  return {
    mode: "daily",
    ...identity,
    moves: 18,
    timeMs: 42370,
    usedHint: false,
    usedSolver: false,
    moveSequence: [1, 2, 3],
    completedAt: 1781071243855,
    ...overrides,
  };
}

test("first reveal is official and a second reveal is practice-only", () => {
  const storage = new MemoryStorage();

  const first = consumeDailyReveal(identity, { storage, now: 1000 });
  const second = consumeDailyReveal(identity, { storage, now: 2000 });

  assert.equal(first.official, true);
  assert.equal(first.persisted, true);
  assert.equal(first.record.officialRevealConsumed, true);
  assert.equal(first.record.attemptCount, 1);
  assert.equal(second.official, false);
  assert.equal(second.record.attemptCount, 2);
  assert.equal(second.record.revealedAt, 1000);
});

test("refresh simulation preserves consumed reveal state", () => {
  const storage = new MemoryStorage();
  consumeDailyReveal(identity, { storage, now: 1000 });

  const loadedAfterRefresh = loadDailyResult(identity, { storage });
  const replayAfterRefresh = consumeDailyReveal(identity, { storage, now: 3000 });

  assert.equal(loadedAfterRefresh.officialRevealConsumed, true);
  assert.equal(replayAfterRefresh.official, false);
  assert.equal(replayAfterRefresh.record.attemptCount, 2);
});

test("date, bracket, and generator version have independent records", () => {
  const storage = new MemoryStorage();
  const alternatives = [
    { ...identity, puzzleKey: "2026-06-11" },
    { ...identity, gridSize: 6 },
    { ...identity, difficulty: "expert" },
    { ...identity, generatorVersion: "daily-v2" },
  ];

  assert.equal(consumeDailyReveal(identity, { storage }).official, true);
  alternatives.forEach((alternative) => {
    assert.equal(consumeDailyReveal(alternative, { storage }).official, true);
  });

  const keys = [identity, ...alternatives].map(getDailyStorageKey);
  assert.equal(new Set(keys).size, keys.length);
});

test("malformed storage fails closed without crashing", () => {
  const storage = new MemoryStorage([
    [getDailyStorageKey(identity), "{not-json"],
  ]);

  const loaded = loadDailyResult(identity, { storage });
  const reveal = consumeDailyReveal(identity, { storage, now: 1000 });

  assert.equal(loaded.officialRevealConsumed, true);
  assert.equal(reveal.official, false);
  assert.equal(reveal.persisted, true);
  assert.equal(reveal.record.schemaVersion, DAILY_RECORD_SCHEMA_VERSION);
});

test("unavailable or unwritable storage never grants eligibility", () => {
  const unavailable = consumeDailyReveal(identity, { storage: null });
  const unwritable = consumeDailyReveal(identity, {
    storage: new WriteFailingStorage(),
  });
  const unreadable = consumeDailyReveal(identity, {
    storage: new ReadFailingStorage(),
  });

  assert.equal(unavailable.official, false);
  assert.equal(unavailable.persisted, false);
  assert.equal(unwritable.official, false);
  assert.equal(unwritable.persisted, false);
  assert.equal(unreadable.official, false);
});

test("legacy v1 results migrate and remain practice-only", () => {
  const legacyKey = "darkenn:daily:v1:2026-06-10:5:hard";
  const storage = new MemoryStorage([
    [legacyKey, JSON.stringify({
      completed: true,
      bestMoves: 19,
      bestTimeMs: 50000,
      completedAt: 1781071243855,
      attempts: 2,
    })],
  ]);

  const migrated = loadDailyResult(identity, { storage });
  const replay = consumeDailyReveal(identity, { storage });

  assert.equal(migrated.schemaVersion, DAILY_RECORD_SCHEMA_VERSION);
  assert.equal(migrated.completed, true);
  assert.equal(migrated.officialRevealConsumed, true);
  assert.equal(migrated.bestMoves, 19);
  assert.equal(migrated.bestTimeMs, 50000);
  assert.equal(migrated.attemptCount, 2);
  assert.ok(storage.getItem(getDailyStorageKey(identity)));
  assert.equal(replay.official, false);
});

test("completed records survive and worse practice runs keep the best", () => {
  const storage = new MemoryStorage();

  consumeDailyReveal(identity, { storage, now: 1000 });
  const firstResult = saveDailyResult(completion(), { storage });

  consumeDailyReveal(identity, { storage, now: 2000 });
  const worseResult = saveDailyResult(completion({
    moves: 20,
    timeMs: 39000,
    completedAt: 1781072243855,
  }), { storage });

  assert.equal(firstResult.completed, true);
  assert.equal(worseResult.completed, true);
  assert.equal(worseResult.attemptCount, 2);
  assert.equal(worseResult.bestMoves, 18);
  assert.equal(worseResult.bestTimeMs, 42370);
  assert.equal(worseResult.completedAt, 1781071243855);
});

test("a better replay updates the local best without restoring eligibility", () => {
  const storage = new MemoryStorage();

  consumeDailyReveal(identity, { storage, now: 1000 });
  saveDailyResult(completion(), { storage });

  const replay = consumeDailyReveal(identity, { storage, now: 2000 });
  const improved = saveDailyResult(completion({
    moves: 17,
    timeMs: 45000,
    completedAt: 1781072243855,
  }), { storage });

  assert.equal(replay.official, false);
  assert.equal(improved.attemptCount, 2);
  assert.equal(improved.bestMoves, 17);
  assert.equal(improved.bestTimeMs, 45000);
});
