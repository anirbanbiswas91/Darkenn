import test from "node:test";
import assert from "node:assert/strict";
import { createLeaderboardService } from "../src/leaderboardService.js";

function rankedService(data) {
  const calls = [];
  const query = {
    select(columns) { calls.push(["select", columns]); return this; },
    eq(column, value) { calls.push(["eq", column, value]); return this; },
    order(column, options) { calls.push(["order", column, options]); return this; },
    async limit(value) { calls.push(["limit", value]); return { data, error: null }; },
  };
  const service = createLeaderboardService({ getClient: () => ({
    from(name) { calls.push(["from", name]); return query; },
  }) });
  return { service, calls };
}

test("ranked Daily filters Half Light to its grid and preserves millisecond timing", async () => {
  const row = { ruleset: "half-light", puzzle_date: "2026-12-07", grid_size: 4,
    nickname: "Moss", moves: 3, par: 3, elapsed_ms: 24_017, rank_position: "2", score: "3189" };
  const { service, calls } = rankedService([row, { ...row, nickname: "Pine" }]);

  const result = await service.loadRankedLeaderboard({ ruleset: "half-light", date: "2026-12-07", limit: 5 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.rows.map(({ rankPosition }) => rankPosition), [2, 2]);
  assert.equal(result.rows[0].timeMs, 24_017);
  assert.equal(result.rows[0].par, 3);
  assert.equal(result.rows[0].score, 3189);
  assert.deepEqual(calls, [
    ["from", "daily_launch_leaderboard"],
    ["select", "ruleset,puzzle_date,grid_size,nickname,moves,par,elapsed_ms,rank_position,score"],
    ["eq", "ruleset", "half-light"],
    ["eq", "puzzle_date", "2026-12-07"],
    ["eq", "grid_size", 4],
    ["order", "rank_position", { ascending: true }],
    ["limit", 5],
  ]);

  calls.length = 0;
  assert.equal((await service.loadRankedLeaderboard({ ruleset: "half-light", date: "2026-12-07", gridSize: 8 })).ok, true);
  assert.deepEqual(calls.find(([, field]) => field === "grid_size"), ["eq", "grid_size", 8]);
  calls.length = 0;
  assert.equal((await service.loadRankedLeaderboard({ ruleset: "half-light", date: "2026-12-07", gridSize: 3 })).ok, false);
  assert.deepEqual(calls, []);
});

test("Full Light rankings require a single valid Daily date and grid", async () => {
  const { service, calls } = rankedService([]);
  for (const badFilters of [
    { ruleset: "casual", season: "2026-12" },
    { ruleset: "full-light", season: "2026-12", date: "2026-12-07" },
    { ruleset: "full-light", date: "2026-02-29" },
    { ruleset: "half-light", season: "2026-13" },
  ]) assert.equal((await service.loadRankedLeaderboard(badFilters)).ok, false);
  assert.deepEqual(calls, []);

  const result = await service.loadRankedLeaderboard({ ruleset: "full-light", date: "2026-12-07", gridSize: 7 });
  assert.equal(result.ok, true);
  assert.deepEqual(calls.filter(([method]) => method === "eq"), [
    ["eq", "ruleset", "full-light"], ["eq", "puzzle_date", "2026-12-07"], ["eq", "grid_size", 7],
  ]);
  assert.equal((await service.loadRankedLeaderboard({ ruleset: "full-light", date: "2026-12-07", gridSize: 8 })).ok, false);
});
