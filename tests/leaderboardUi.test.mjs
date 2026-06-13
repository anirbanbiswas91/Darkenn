import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexSource = readFileSync(resolve(__dirname, "../index.html"), "utf8");
const leaderboardSource = readFileSync(resolve(__dirname, "../leaderboard.html"), "utf8");
const leaderboardPageSource = readFileSync(resolve(__dirname, "../src/leaderboardPage.js"), "utf8");
const mainSource = readFileSync(resolve(__dirname, "../src/main.js"), "utf8");
const uiSource = readFileSync(resolve(__dirname, "../src/ui.js"), "utf8");

test("Global Leaderboard card has Hall of Calm preview and a standalone page button", () => {
  assert.match(indexSource, /id="leaderboard-trigger"[^>]+href="leaderboard\.html"/);
  assert.match(indexSource, /Hall of Calm/);
  assert.match(indexSource, /Top five all-time/);
  assert.match(indexSource, />#</);
  assert.match(indexSource, />Player</);
  assert.match(indexSource, />Score</);
  assert.doesNotMatch(indexSource, /Open rankings/);
  assert.match(indexSource, /<a class="leaderboard-trigger"[^>]+>\s*<span[^>]+><\/span>\s*Global Leaderboard\s*<\/a>/);
  assert.doesNotMatch(indexSource, /id="leaderboard-modal"/);
  assert.doesNotMatch(indexSource, /id="leaderboard-close"/);
  assert.doesNotMatch(indexSource, /id="leaderboard-retry"/);
  assert.doesNotMatch(indexSource, /data-leaderboard-grid-size/);
  assert.doesNotMatch(indexSource, /data-leaderboard-difficulty/);
  assert.doesNotMatch(indexSource, /leaderboard-date-input/);
  assert.doesNotMatch(mainSource, /showLeaderboardModal|hideLeaderboardModal|renderLeaderboardModal/);
});

test("Global Leaderboard page has the MVP table and Back to Game controls", () => {
  assert.match(leaderboardSource, /<body class="leaderboard-page">/);
  assert.match(leaderboardSource, /leaderboard-page-lotus/);
  assert.match(leaderboardSource, /leaderboard-info/);
  assert.match(leaderboardSource, /Score formula/);
  assert.match(leaderboardSource, /Score combines board value, puzzle hardness, move efficiency, and a small time bonus\./);
  assert.match(leaderboardSource, /Global Leaderboard/);
  assert.doesNotMatch(leaderboardSource, /<p class="eyebrow">Global Leaderboard<\/p>/);
  assert.match(leaderboardSource, /Ranked by official score\. <span>Daily Challenge scores only\.<\/span>/);
  assert.doesNotMatch(leaderboardSource, /leaderboard-page-helper/);
  assert.match(leaderboardSource, /Back to Game/);

  const columnOrder = [
    "Rank",
    "Player",
    "Date",
    "Grid",
    "Difficulty",
    "Moves",
    "Time",
    "Score",
  ];
  let previousIndex = -1;
  for (const column of columnOrder) {
    const index = leaderboardSource.indexOf(`>${column}<`);
    assert.ok(index > previousIndex, `${column} should appear after the previous column`);
    previousIndex = index;
  }
});

test("Global Leaderboard page has the simplified empty state and no retry", () => {
  assert.match(leaderboardSource, /No official scores yet\./);
  assert.match(leaderboardSource, /Finish a Daily Challenge to place on the Global Leaderboard\./);
  assert.doesNotMatch(leaderboardSource, /Retry/);
  assert.doesNotMatch(leaderboardSource, /No official entries for this bracket/);
});

test("Leaderboard page renders rows safely and highlights score", () => {
  assert.match(leaderboardPageSource, /loadGlobalLeaderboard/);
  assert.match(leaderboardPageSource, /getUTCDate\(\)/);
  assert.match(leaderboardPageSource, /\$\{monthFormatter\.format\(date\)\}, \$\{date\.getUTCFullYear\(\)\}/);
  assert.match(leaderboardPageSource, /formatInteger\(row\.score\)/);
  assert.match(leaderboardPageSource, /className = className/);
  assert.doesNotMatch(leaderboardPageSource, /innerHTML\s*=/);
  assert.match(leaderboardSource, /class="score-column"/);
  assert.match(uiSource, /TODO: Reintroduce grid\/difficulty filters/);
});

test("Global Leaderboard card preview renders top five rows safely", () => {
  assert.match(mainSource, /loadGlobalLeaderboard\(\{ limit: 5 \}\)/);
  assert.match(uiSource, /renderLeaderboardPreview/);
  assert.match(uiSource, /leaderboardNumberFormatter\.format\(row\.score\)/);
  assert.doesNotMatch(uiSource, /innerHTML\s*=/);
});
