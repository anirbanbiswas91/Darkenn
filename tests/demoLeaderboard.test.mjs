import test from "node:test";
import assert from "node:assert/strict";
import { getDemoLeaderboard } from "../src/demoLeaderboard.js";
import { computeRankedScore } from "../src/rankedScore.js";

const localhost = new URL("http://localhost:8015/leaderboard.html");

test("demo rows are restricted to exact loopback hosts and respect preview off", () => {
  const options = { ruleset: "full-light" };
  for (const hostname of ["localhost", "127.0.0.1", "[::1]"]) {
    assert.ok(getDemoLeaderboard(new URL(`http://${hostname}:8015/leaderboard.html`), options)?.length);
    assert.equal(getDemoLeaderboard(new URL(`http://${hostname}:8015/leaderboard.html?preview=off`), options), null);
  }
  for (const hostname of ["darkenn.com", "localhost.example.com", "127.0.0.1.example.com", "192.168.1.8"]) {
    assert.equal(getDemoLeaderboard(new URL(`https://${hostname}/leaderboard.html?preview=all`), options), null);
  }
  assert.equal(getDemoLeaderboard(localhost, { ruleset: "constructor" }), null);
});

test("both demo styles span multiple grids and sort strictly by score descending", () => {
  const fullLight = getDemoLeaderboard(localhost, { ruleset: "full-light" });
  const halfLight = getDemoLeaderboard(localhost, { ruleset: "half-light" });
  assert.deepEqual(fullLight.map(({ rankPosition }) => rankPosition), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(halfLight.map(({ rankPosition }) => rankPosition), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(new Set([...fullLight, ...halfLight].map(({ nickname }) => nickname)).size, 20);
  assert.deepEqual([...new Set(fullLight.map(({ gridSize }) => gridSize))].sort(), [4, 5, 6, 7]);
  assert.deepEqual([...new Set(halfLight.map(({ gridSize }) => gridSize))].sort(), [4, 5, 6, 7, 8]);

  for (const [ruleset, rows] of [["full-light", fullLight], ["half-light", halfLight]]) {
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      assert.equal(row.ruleset, ruleset);
      assert.equal("puzzleKey" in row, false);
      assert.equal(row.timeMs, row.elapsedSeconds * 1000);
      assert.equal(row.score, computeRankedScore({ ruleset, size: row.gridSize, par: row.par, moves: row.moves, elapsedMs: row.timeMs }));
      if (index > 0) {
        assert.ok(rows[index - 1].score >= row.score);
      }
    }
    assert.deepEqual(getDemoLeaderboard(localhost, { ruleset, limit: 5 }), rows.slice(0, 5));
  }
});
