import assert from "node:assert/strict";
import test from "node:test";
import { canonicalBoard, actionGroups, distances4, boardMask } from "../scripts/authorFoldExpansion.mjs";
import { HALF_LIGHT_CAMPAIGN, PUZZLES, applyFoldTap, getFoldSessionPuzzle, loadFoldCampaign, selectFoldPuzzle, toggleFoldAxis } from "../src/foldGame.js";
import { getSessionHint } from "../src/foldHints.js";
import { FULL_LIGHT_CAMPAIGN } from "../src/fullLightCampaign.js";
import { getMinimumMoveCount } from "../src/solver.js";
import { evaluateChaseResistance } from "../src/strategyResistance.js";

function canonical({ initialBoard, size }) {
  const lines = Array.from({ length: size }, (_, row) => initialBoard.slice(row * size, (row + 1) * size).join(""));
  return `${size}:${canonicalBoard(lines.join("/"))}`;
}

test("both public campaigns have five 60-stage chapters and preserve every published Half Light board", () => {
  for (const [catalogue, minimum] of [[FULL_LIGHT_CAMPAIGN, 3], [HALF_LIGHT_CAMPAIGN, 4]]) {
    assert.equal(catalogue.length, 300);
    assert.equal(new Set(catalogue.map(({ id }) => id)).size, 300);
    for (let size = minimum; size < minimum + 5; size++) {
      const chapter = catalogue.filter((stage) => stage.size === size);
      assert.equal(chapter.length, 60);
      assert.ok(chapter.every(({ initialBoard }) => initialBoard.length === size * size));
      const difficulty = chapter.map((stage) => stage.par ?? stage.targetTaps);
      const ordered = size === 4 && minimum === 4 ? difficulty.slice(12) : difficulty;
      assert.deepEqual(ordered, ordered.toSorted((a, b) => a - b));
    }
  }

  const prior = new Map(PUZZLES.map((stage) => [stage.id, stage]));
  for (const stage of HALF_LIGHT_CAMPAIGN) {
    if (prior.has(stage.id)) assert.equal(stage, prior.get(stage.id));
  }
  const reserved = new Set(PUZZLES.map(canonical));
  for (const stage of [...FULL_LIGHT_CAMPAIGN, ...HALF_LIGHT_CAMPAIGN.filter(({ id }) => !prior.has(id))]) {
    const key = canonical(stage);
    assert.ok(!reserved.has(key), stage.id);
    reserved.add(key);
  }
});

test("every authored Full Light board has the declared exact par and 4×4 ranked boards stay private", () => {
  for (const { id, initialBoard, size, par } of FULL_LIGHT_CAMPAIGN) {
    assert.ok(par > 0);
    assert.equal(getMinimumMoveCount(initialBoard, size), par, id);
    if (size === 4) assert.equal(evaluateChaseResistance(initialBoard, size).eligible, false, id);
  }
});

test("every Half Light stage is playable through the live campaign and finishes flat", () => {
  const session = loadFoldCampaign({ previewAll: true, storage: null });
  const four = distances4(Object.values(actionGroups(4)).flat());
  const original = new Set(PUZZLES.map(({ id }) => id));
  for (let index = 0; index < HALF_LIGHT_CAMPAIGN.length; index++) {
    let game = selectFoldPuzzle(session, index);
    const stage = getFoldSessionPuzzle(game);
    assert.equal(stage, HALF_LIGHT_CAMPAIGN[index]);
    assert.deepEqual(stage.axes, ["vertical", "horizontal"], stage.id);
    assert.equal(stage.allowDoubleFold, true, stage.id);
    if (stage.size === 4 && !original.has(stage.id)) {
      assert.equal(four[Number(boardMask(stage.initialBoard))], stage.targetTaps);
    }
    for (let count = 0; count < 3 * stage.targetTaps + 4 && !game.solved; count++) {
      const hint = getSessionHint(game);
      assert.ok(hint, `${stage.id} missing hint`);
      game = hint.action === "tap" ? applyFoldTap(game, hint.index) : toggleFoldAxis(game, hint.axis);
    }
    assert.ok(game.solved && game.orientation === "none" && game.moves <= stage.targetTaps, stage.id);
  }
});

test("normal Half Light links respect locked grids and open after twelve clears under launch storage", () => {
  const firstFive = HALF_LIGHT_CAMPAIGN[60];
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) };
  const locked = loadFoldCampaign({ stageId: firstFive.id, storage });
  assert.equal(locked.size, 4);
  assert.equal(selectFoldPuzzle(locked, 60), locked);
  values.set("darkenn:campaign:half-light:v1", JSON.stringify({
    progress: Object.fromEntries(HALF_LIGHT_CAMPAIGN.slice(0, 12).map(({ id, targetTaps }) => [id, targetTaps])),
  }));
  const unlocked = loadFoldCampaign({ stageId: firstFive.id, storage });
  assert.equal(unlocked.size, 5);
  assert.equal(getFoldSessionPuzzle(unlocked).id, firstFive.id);
  assert.equal(selectFoldPuzzle(unlocked, 61), unlocked);
});
