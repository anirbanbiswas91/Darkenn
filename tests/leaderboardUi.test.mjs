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
  assert.match(indexSource, /<h2 class="leaderboard-context">\s*<svg[^>]+aria-hidden="true"[^>]*>[\s\S]*?<\/svg>\s*Hall of Calm\s*<\/h2>/);
  assert.match(indexSource, /Top five Daily players/);
  assert.match(indexSource, />#</);
  assert.match(indexSource, />Player</);
  assert.match(indexSource, />Score · Grid</);
  assert.doesNotMatch(indexSource, /Open rankings/);
  assert.match(indexSource, /<a class="leaderboard-trigger"[^>]+>\s*<svg[^>]+aria-hidden="true"[^>]*>[\s\S]*?<\/svg>\s*Global Leaderboard\s*<\/a>/);
  assert.doesNotMatch(indexSource, /id="leaderboard-modal"/);
  assert.doesNotMatch(indexSource, /id="leaderboard-close"/);
  assert.doesNotMatch(indexSource, /id="leaderboard-retry"/);
  assert.doesNotMatch(indexSource, /data-leaderboard-grid-size/);
  assert.doesNotMatch(indexSource, /data-leaderboard-difficulty/);
  assert.doesNotMatch(indexSource, /leaderboard-date-input/);
  assert.doesNotMatch(mainSource, /showLeaderboardModal|hideLeaderboardModal|renderLeaderboardModal/);
});

test("Global Leaderboard shows the score-ranked table with only a puzzle style switch", () => {
  assert.match(leaderboardSource, /<body class="leaderboard-page" data-play-view="daily">/);
  assert.match(leaderboardSource, /leaderboard-page-lotus/);
  assert.match(leaderboardSource, /leaderboard-info/);
  assert.match(leaderboardSource, /aria-label="How Daily scoring works"/);
  assert.match(leaderboardSource, /Solving with fewer taps and in less time earns more points\./);
  assert.match(leaderboardSource, /Higher scores rank first across all grids and days\. Faster ranked time breaks score ties\./);
  assert.match(leaderboardSource, /Global Leaderboard/);
  const globeArt = /<circle cx="10" cy="10" r="9\.3" \/>\s*<ellipse cx="10" cy="10" rx="4\.2" ry="9\.3" \/>\s*<path d="M1 10h18" \/>/;
  assert.match(leaderboardSource, /class="outline-icon leaderboard-title-icon"[^>]+aria-hidden="true"/);
  assert.match(leaderboardSource, globeArt);
  assert.match(indexSource, globeArt);
  assert.doesNotMatch(leaderboardSource, /<p class="eyebrow">Global Leaderboard<\/p>/);
  assert.match(leaderboardSource, /id="leaderboard-ruleset" role="group" aria-label="Puzzle style"/);
  assert.match(leaderboardSource, /data-rank-ruleset="full-light"[^>]+>Full Light/);
  assert.match(leaderboardSource, /data-rank-ruleset="half-light"[^>]+>Half Light/);
  assert.doesNotMatch(leaderboardSource, /id="leaderboard-size-picker"|data-rank-size=/);
  assert.doesNotMatch(leaderboardSource, />\s*(?:Puzzle style|Standings|Date)\s*</i);
  assert.doesNotMatch(leaderboardSource, /data-rank-view|id="leaderboard-archive"|type="(?:date|month)"/);
  assert.doesNotMatch(leaderboardSource, /leaderboard-page-helper/);
  assert.equal(leaderboardSource.match(/Back to Game/g).length, 1);

  const columnOrder = [
    "Rank",
    "Player",
    "Score",
    "Grid",
    "Taps",
    "Par",
    "Ranked time",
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

test("Leaderboard page renders rows safely without date filtering and highlights score", () => {
  assert.doesNotMatch(leaderboardPageSource, /loadGlobalLeaderboard/);
  assert.match(leaderboardPageSource, /loadRankedLeaderboard\(\{ ruleset: selectedRuleset, limit: 100 \}\)/);
  assert.doesNotMatch(leaderboardPageSource, /puzzle_date|formatDate|scheduleRollover|sizePicker/);
  assert.equal(leaderboardPageSource.match(/\["Score", "score-cell", \(row\) => formatInteger\(row\.score\)\]/g).length, 1);
  assert.match(leaderboardSource, /class="score-column">Score/);
  assert.match(leaderboardPageSource, /className = className/);
  assert.doesNotMatch(leaderboardPageSource, /innerHTML\s*=/);
  assert.match(leaderboardPageSource, /"score-cell"/);
  assert.match(leaderboardPageSource, /version !== requestVersion/);
});

test("Global Leaderboard card preview renders top five score + grid rows safely", () => {
  assert.match(mainSource, /loadRankedLeaderboard\(\{ ruleset, limit: 5 \}\)/);
  assert.match(uiSource, /renderLeaderboardPreview/);
  assert.match(uiSource, /leaderboardNumberFormatter\.format\(row\.score\)/);
  assert.match(uiSource, /formatGridSize\(row\.gridSize\)/);
  assert.doesNotMatch(uiSource, /innerHTML\s*=/);
});
