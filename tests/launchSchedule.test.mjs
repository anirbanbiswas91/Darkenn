import assert from "node:assert/strict";
import test from "node:test";
import { generateLaunchDaily, getFullLightFourCatalogue, verifyLaunchDaily } from "../scripts/authorLaunchDaily.mjs";

test("the Full Light 4×4 V3 rotation reserves exactly 32 boards and nine symmetry classes", () => {
  const boards = getFullLightFourCatalogue();
  assert.equal(boards.length, 32);
  assert.equal(new Set(boards.map(({ key }) => key)).size, 9);
  assert.equal(boards.filter(({ result }) => result.tier === "expert").length, 1);
});

test("strict fallback can serve every non-rotation bracket and still excludes Practice overlap", () => {
  const start = "2027-01-02";
  const rows = generateLaunchDaily({ start, days: 1, secret: Buffer.alloc(32, 118), maxDraws: 0 });
  assert.deepEqual(verifyLaunchDaily(rows, start, 1), { catalogue: 1, generated: 0, fallback: 8 });
  const [first, ...remaining] = rows;
  assert.throws(() => verifyLaunchDaily([{ ...first, practice_board: first.board }, ...remaining], start, 1), /overlaps/);
});

test("extending a launch bundle keeps every installed commitment and Practice board", () => {
  const start = "2027-01-02";
  const secret = Buffer.alloc(32, 42);
  const history = generateLaunchDaily({ start, days: 1, secret });
  const extended = generateLaunchDaily({ start, days: 2, secret, history });
  assert.deepEqual(extended.slice(0, history.length), history);
  assert.equal(Object.values(verifyLaunchDaily(extended, start, 2)).reduce((total, value) => total + value, 0), 18);
});
