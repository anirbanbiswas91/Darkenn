import assert from "node:assert/strict";
import test from "node:test";
import {
  canSelectCampaignStage,
  discardPrelaunchProgress,
  getCampaignSizeStatus,
  getCampaignUnlock,
  loadCampaignSave,
  recordCampaignClear,
  saveCampaign,
} from "../src/casualCampaign.js";

const stages = [3, 4, 5].flatMap((size) => Array.from({ length: 60 }, (_, index) => ({
  size, id: `${size}-${index + 1}`,
})));

function clear(save, start, count) {
  for (let index = start; index < start + count; index++) {
    save = recordCampaignClear(stages, save, index, { moves: 5, timeMs: 3500 });
  }
  return save;
}

test("first clears open the next stage and twelve open only the next size", () => {
  const fresh = loadCampaignSave("full-light", stages);
  assert.equal(canSelectCampaignStage(stages, fresh.progress, 0), true);
  assert.equal(canSelectCampaignStage(stages, fresh.progress, 1), false);
  assert.equal(canSelectCampaignStage(stages, fresh.progress, 60), false);

  let save = clear(fresh, 0, 11);
  save = recordCampaignClear(stages, save, 0, { moves: 2, timeMs: 1000 });
  assert.equal(getCampaignSizeStatus(stages, save.progress, 3).cleared, 11);
  assert.equal(getCampaignSizeStatus(stages, save.progress, 4).remaining, 1);

  save = clear(save, 11, 1);
  assert.equal(canSelectCampaignStage(stages, save.progress, 12), true);
  assert.equal(canSelectCampaignStage(stages, save.progress, 60), true);
  assert.equal(canSelectCampaignStage(stages, save.progress, 61), false);
  assert.equal(canSelectCampaignStage(stages, save.progress, 120), false);
  assert.equal(getCampaignSizeStatus(stages, clear(save, 12, 48).progress, 3).cleared, 60);
});

test("hint clears unlock the next stage and demo clears leave history alone", () => {
  const fresh = loadCampaignSave("half-light", stages);
  const demo = recordCampaignClear(stages, fresh, 60, { moves: 1, timeMs: 100, previewAll: true });
  assert.equal(demo, fresh);
  const assisted = recordCampaignClear(stages, fresh, 0, { moves: 4, timeMs: 2000, usedHint: true });
  assert.deepEqual(assisted.progress, { "3-1": 4 });
  assert.deepEqual(assisted.bestTimes, {});

  const fractional = recordCampaignClear(stages, fresh, 0, { moves: 2, timeMs: 4237.68 });
  assert.equal(fractional.progress["3-1"], 2);
  assert.equal(fractional.bestTimes["3-1"], 4238);

  const previewCleared = recordCampaignClear(stages, fresh, 60, { moves: 3, timeMs: 3100.4, allowAnyStage: true });
  assert.equal(previewCleared.progress["4-1"], 3);
  assert.equal(previewCleared.bestTimes["4-1"], 3100);
});

test("gameplay saves merge bests and bookmarks per style without reading prelaunch keys", () => {
  const data = new Map([["darkenn:fold-progress:v1", JSON.stringify({ "3-1": 1 })]]);
  const storage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
  const fresh = loadCampaignSave("half-light", stages, storage);
  assert.deepEqual(fresh.progress, {});

  const first = clear(fresh, 0, 12);
  saveCampaign("half-light", stages, { ...first, activeId: stages[60].id }, storage);
  const reloaded = loadCampaignSave("half-light", stages, storage);
  assert.equal(reloaded.activeId, "4-1");
  assert.equal(Object.keys(reloaded.progress).length, 12);
  assert.deepEqual(loadCampaignSave("full-light", stages, storage).progress, {});

  const better = recordCampaignClear(stages, fresh, 0, { moves: 2, timeMs: 900 });
  const merged = saveCampaign("half-light", stages, better, storage);
  assert.equal(merged.progress["3-1"], 2);
  assert.equal(merged.bestTimes["3-1"], 900);
  assert.equal(merged.progress["3-12"], 5);
});

test("the launch reset removes old gameplay keys and preserves account, campaign and settings data", () => {
  const keys = new Map([
    ["darkenn_best_moves", "old"], ["darkenn:daily:v2:old-result", "old"], ["darkenn:fold-progress:v1", "old"],
    ["darkenn:auth:v1", "preserved"], ["darkenn:campaign:half-light:v1", "preserved"], ["darkenn:sound:v1", "preserved"],
  ]);
  const storage = {
    get length() { return keys.size; },
    key: (index) => [...keys.keys()][index],
    removeItem: (key) => keys.delete(key),
  };
  discardPrelaunchProgress(storage);
  discardPrelaunchProgress(storage);
  assert.deepEqual([...keys.keys()], ["darkenn:auth:v1", "darkenn:campaign:half-light:v1", "darkenn:sound:v1"]);
});

test("unlock messages mark 12-clear grid milestones and full-campaign completion", () => {
  const beforeSizeDone = clear(loadCampaignSave("full-light", stages), 0, 59);
  const afterSizeDone = recordCampaignClear(stages, beforeSizeDone, 59, { moves: 3, timeMs: 1000 });
  assert.equal(getCampaignUnlock(stages, afterSizeDone.progress, beforeSizeDone.progress, 59), "3×3 complete.");

  let almostAll = clear(afterSizeDone, 60, 60);
  almostAll = clear(almostAll, 120, 59);
  const finalSave = recordCampaignClear(stages, almostAll, 179, { moves: 3, timeMs: 1000 });
  assert.equal(getCampaignUnlock(stages, finalSave.progress, almostAll.progress, 179), "All 180 stages complete.");
});
