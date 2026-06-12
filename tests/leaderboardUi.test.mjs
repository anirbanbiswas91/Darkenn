import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexSource = readFileSync(resolve(__dirname, "../index.html"), "utf8");
const mainSource = readFileSync(resolve(__dirname, "../src/main.js"), "utf8");
const uiSource = readFileSync(resolve(__dirname, "../src/ui.js"), "utf8");

test("Global Leaderboard has a real trigger and accessible dialog", () => {
  assert.match(indexSource, /id="leaderboard-trigger"/);
  assert.doesNotMatch(indexSource, /lb-soon-badge/);
  assert.match(indexSource, /id="leaderboard-modal"/);
  assert.match(indexSource, /role="dialog"/);
  assert.match(indexSource, /aria-labelledby="leaderboard-modal-title"/);
  assert.match(indexSource, /id="leaderboard-retry"/);
});

test("Leaderboard dialog supports independent filters without changing game setup", () => {
  assert.match(mainSource, /leaderboardFilters/);
  assert.match(mainSource, /updateLeaderboardFilters/);
  assert.match(mainSource, /loadDailyLeaderboard\(filters\)/);
  assert.doesNotMatch(mainSource, /state\.gridSize = patch\.gridSize/);
  assert.doesNotMatch(mainSource, /state\.difficulty = patch\.difficulty/);
});

test("Leaderboard UI has close, Escape, focus trap, stale response guard, and safe row creation", () => {
  assert.match(uiSource, /trapLeaderboardFocus/);
  assert.match(uiSource, /event\.key === "Escape"/);
  assert.match(uiSource, /textContent = row\.nickname/);
  assert.doesNotMatch(uiSource, /innerHTML\s*=/);
  assert.match(mainSource, /requestVersion !== leaderboardRequestVersion/);
  assert.match(mainSource, /!state\.leaderboardOpen/);
});

test("Leaderboard own-row highlight uses public nickname, not private ids", () => {
  assert.match(uiSource, /is-own-row/);
  assert.match(uiSource, /state\.profileNickname/);
  assert.doesNotMatch(uiSource, /user_id|attempt_id|provider|email/);
});
