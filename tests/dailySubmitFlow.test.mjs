import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const mainSource = readFileSync(resolve(__dirname, "../src/main.js"), "utf8");
const stateSource = readFileSync(resolve(__dirname, "../src/state.js"), "utf8");
const indexSource = readFileSync(resolve(__dirname, "../index.html"), "utf8");
const uiSource = readFileSync(resolve(__dirname, "../src/ui.js"), "utf8");

test("Daily submit flow uses the verified submission service, not legacy score scaffolding", () => {
  assert.match(mainSource, /createDailyScoreSubmissionService/);
  assert.match(mainSource, /dailyScoreSubmissionService\.submitDailyScore/);
  assert.doesNotMatch(mainSource, /ensurePlayer/);
  assert.doesNotMatch(mainSource, /submitScore/);
});

test("Daily submit state is represented explicitly and resettable", () => {
  assert.match(stateSource, /dailySubmissionStatus/);
  assert.match(stateSource, /dailySubmissionResult/);
  assert.match(stateSource, /dailySubmissionError/);
  assert.match(stateSource, /dailySubmissionOwnerId/);
  assert.match(mainSource, /function resetDailySubmissionState/);
});

test("Daily submit guard rejects practice, ineligible, and cross-account retries", () => {
  assert.match(mainSource, /state\.dailyPracticeOnly \|\| !state\.leaderboardEligible/);
  assert.match(mainSource, /state\.authUserId !== state\.dailySubmissionOwnerId/);
  assert.match(mainSource, /This Daily result belongs to a different signed-in account/);
});

test("Daily solve prepares the candidate and auto-submits after solve", () => {
  assert.match(mainSource, /markDailySubmissionReady\(candidate\)/);
  assert.match(mainSource, /void submitDailyCompletion\(\)/);
  assert.match(mainSource, /playInkTransition\(\(\) => showWinModal\(state\)\)/);
});

test("Win modal exposes a retry-only surface for retryable submission errors", () => {
  assert.match(indexSource, /id="daily-submit-panel"/);
  assert.match(indexSource, /id="daily-submit-retry"/);
  assert.doesNotMatch(indexSource, /id="daily-submit-rank"/);
  assert.doesNotMatch(indexSource, />Rank</);
  assert.match(mainSource, /onRetryDailySubmit/);
  assert.match(mainSource, /bindModalHandlers/);
});

test("Win modal primary action is relabeled but keeps the new-puzzle flow", () => {
  assert.match(indexSource, /id="modal-new-puzzle">Back to Game<\/button>/);
  assert.match(uiSource, /modalNewPuzzleButton\.addEventListener\("click", handlers\.onNewPuzzle\)/);
  assert.match(mainSource, /onNewPuzzle:\s*\(\) => \{[\s\S]*hideWinModal\(\);[\s\S]*startNewPuzzle\(\);[\s\S]*renderGame\(\);[\s\S]*\}/);
});
