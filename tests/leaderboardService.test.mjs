import test from "node:test";
import assert from "node:assert/strict";

import {
  __leaderboardServiceTest,
  createLeaderboardService,
} from "../src/leaderboardService.js";

function filters(overrides = {}) {
  return {
    puzzleKey: "2026-06-12",
    gridSize: 5,
    difficulty: "hard",
    generatorVersion: "daily-v1",
    ...overrides,
  };
}

test("leaderboard query reads only the safe public view columns", async () => {
  const calls = [];
  const query = {
    select(columns) {
      calls.push(["select", columns]);
      return this;
    },
    eq(column, value) {
      calls.push(["eq", column, value]);
      return this;
    },
    order(column, options) {
      calls.push(["order", column, options]);
      return this;
    },
    async limit(value) {
      calls.push(["limit", value]);
      return {
        data: [{
          rank_position: 1,
          nickname: "Anirban91",
          moves: 12,
          time_ms: 42370,
          score: 1800,
          created_at: "2026-06-12T00:00:00.000Z",
          mode: "daily",
          puzzle_key: "2026-06-12",
          grid_size: 5,
          difficulty: "hard",
          generator_version: "daily-v1",
        }],
        error: null,
      };
    },
  };
  const service = createLeaderboardService({
    getClient: () => ({
      from(name) {
        calls.push(["from", name]);
        return query;
      },
    }),
  });

  const result = await service.loadDailyLeaderboard(filters());

  assert.equal(result.ok, true);
  assert.equal(result.rows[0].nickname, "Anirban91");
  assert.deepEqual(calls.slice(0, 7), [
    ["from", "daily_leaderboard"],
    ["select", __leaderboardServiceTest.PUBLIC_LEADERBOARD_COLUMNS],
    ["eq", "mode", "daily"],
    ["eq", "puzzle_key", "2026-06-12"],
    ["eq", "grid_size", 5],
    ["eq", "difficulty", "hard"],
    ["eq", "generator_version", "daily-v1"],
  ]);
  assert.doesNotMatch(__leaderboardServiceTest.PUBLIC_LEADERBOARD_COLUMNS, /user_id|attempt_id|email|provider|move_sequence/);
});

test("leaderboard filters reject unavailable Daily brackets", () => {
  assert.equal(__leaderboardServiceTest.normalizeFilters(filters({ gridSize: 3 })).ok, false);
  assert.equal(__leaderboardServiceTest.normalizeFilters(filters({ gridSize: 4, difficulty: "easy" })).ok, false);
  assert.equal(__leaderboardServiceTest.normalizeFilters(filters({ puzzleKey: "bad-date" })).ok, false);
  assert.equal(__leaderboardServiceTest.normalizeFilters(filters({ difficulty: "casual" })).ok, false);
});

test("missing client returns a calm public-read error", async () => {
  const service = createLeaderboardService({ getClient: () => null });

  const result = await service.loadDailyLeaderboard(filters());

  assert.equal(result.ok, false);
  assert.equal(result.rows.length, 0);
  assert.equal(result.error, "Global Leaderboard is not ready yet.");
});
