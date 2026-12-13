import test from "node:test";
import assert from "node:assert/strict";
import { getDemoLeaderboard } from "../src/demoLeaderboard.js";
import { computeRankedScore } from "../src/rankedScore.js";

const date = "2026-12-08";
const localhost = new URL("http://localhost:8015/leaderboard.html");

test("demo rows are restricted to exact loopback hosts and respect preview off", () => {
  const options = { ruleset: "full-light", date };
  for (const hostname of ["localhost", "127.0.0.1", "[::1]"]) {
    assert.ok(getDemoLeaderboard(new URL(`http://${hostname}:8015/leaderboard.html`), options)?.length);
    assert.equal(getDemoLeaderboard(new URL(`http://${hostname}:8015/leaderboard.html?preview=off`), options), null);
  }
  for (const hostname of ["darkenn.com", "localhost.example.com", "127.0.0.1.example.com", "192.168.1.8"]) {
    assert.equal(getDemoLeaderboard(new URL(`https://${hostname}/leaderboard.html?preview=all`), options), null);
  }
  assert.equal(getDemoLeaderboard(localhost, { ruleset: "constructor", date }), null);
});

test("both demo brackets use ranked scoring and stable places", () => {
  const fullLight = getDemoLeaderboard(localhost, { ruleset: "full-light", date, gridSize: 5 });
  const halfLight = getDemoLeaderboard(localhost, { ruleset: "half-light", date });
  assert.deepEqual(fullLight.map(({ rankPosition }) => rankPosition), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(halfLight.map(({ rankPosition }) => rankPosition), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(new Set([...fullLight, ...halfLight].map(({ nickname }) => nickname)).size, 20);

  for (const [ruleset, gridSize, par, rows] of [["full-light", 5, 8, fullLight], ["half-light", 4, 4, halfLight]]) {
    for (const row of rows) {
      assert.equal(row.ruleset, ruleset);
      assert.equal(row.puzzleKey, date);
      assert.equal(row.gridSize, gridSize);
      assert.equal(row.par, par);
      assert.equal(row.timeMs, row.elapsedSeconds * 1000);
      assert.equal(row.score, computeRankedScore({ ruleset, size: gridSize, par, moves: row.moves, elapsedMs: row.timeMs }));
    }
    assert.deepEqual(getDemoLeaderboard(localhost, { ruleset, date, gridSize, limit: 5 }), rows.slice(0, 5));
  }
});

test("each Half Light demo grid has its own bracket and sample players", () => {
  const allNames = new Set();
  for (const [gridSize, par] of [[4, 4], [5, 5], [6, 5], [7, 6], [8, 7]]) {
    const rows = getDemoLeaderboard(localhost, { ruleset: "half-light", date, gridSize });
    assert.equal(rows.length, 10);
    for (const row of rows) {
      assert.equal(row.gridSize, gridSize);
      assert.equal(row.par, par);
      assert.equal(row.score, computeRankedScore({ ruleset: "half-light", size: gridSize, par, moves: row.moves, elapsedMs: row.timeMs }));
      allNames.add(row.nickname);
    }
  }
  assert.equal(allNames.size, 50);
});
