import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("the homepage uses ranked action receipts and has retired the legacy score submission flow", () => {
  const main = read("src/main.js");
  const game = read("src/rankedDailyGame.js");
  const edge = read("supabase/functions/daily-ranked/index.ts");
  assert.doesNotMatch(main, /createDailyScoreSubmissionService|generateDailyPuzzle|consumeDailyReveal/);
  assert.match(game, /send: \(payload\) => request\("append", pinned, payload\)/);
  assert.match(game, /if \(receipt\.status === "solved"\) finish\(lobby, receipt\)/);
  assert.match(edge, /\.rpc\("process_daily_launch_request"/);
});

test("verified result shows rank and par without a separate score retry control", () => {
  const index = read("index.html");
  const ui = read("src/ui.js");
  assert.match(index, /id="daily-submit-par"/);
  assert.match(index, /id="daily-submit-rank"/);
  assert.doesNotMatch(index, /id="daily-submit-retry"/);
  assert.match(ui, /state\.dailyPracticeOnly \? null : state\.rankedDaily\?\.result/);
  assert.match(ui, /modalNewPuzzleButton\.addEventListener\("click", handlers\.onNewPuzzle\)/);
});
