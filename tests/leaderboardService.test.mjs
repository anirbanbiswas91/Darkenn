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

test("global leaderboard queries by style across all grids and dates without date fields", async () => {
  const row = { ruleset: "half-light", grid_size: 8, nickname: "Moss", moves: 7, par: 7,
    elapsed_ms: 24_017, rank_position: "1", score: "10637" };
  const { service, calls } = rankedService([row, { ...row, grid_size: 4, nickname: "Pine", rank_position: "2", score: "3189" }]);

  const result = await service.loadRankedLeaderboard({ ruleset: "half-light", limit: 5 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.rows.map(({ rankPosition }) => rankPosition), [1, 2]);
  assert.deepEqual(result.rows.map(({ gridSize }) => gridSize), [8, 4]);
  assert.equal(result.rows[0].timeMs, 24_017);
  assert.equal(result.rows[0].par, 7);
  assert.equal(result.rows[0].score, 10637);
  assert.equal("puzzleKey" in result.rows[0], false);
  assert.deepEqual(calls, [
    ["from", "daily_launch_leaderboard"],
    ["select", "ruleset,grid_size,nickname,moves,par,elapsed_ms,rank_position,score"],
    ["eq", "ruleset", "half-light"],
    ["order", "rank_position", { ascending: true }],
    ["limit", 5],
  ]);
});

test("global leaderboard rejects invalid rulesets and clamps limits", async () => {
  const { service, calls } = rankedService([]);
  for (const badFilters of [
    undefined,
    {},
    { ruleset: "casual" },
    { ruleset: "standard" },
  ]) assert.equal((await service.loadRankedLeaderboard(badFilters)).ok, false);
  assert.deepEqual(calls, []);

  const result = await service.loadRankedLeaderboard({ ruleset: "full-light", limit: 250 });
  assert.equal(result.ok, true);
  assert.deepEqual(calls.filter(([method]) => method === "eq"), [["eq", "ruleset", "full-light"]]);
  assert.deepEqual(calls.find(([method]) => method === "limit"), ["limit", 100]);
});
