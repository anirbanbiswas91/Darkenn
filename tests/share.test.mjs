import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildCampaignSharePayload, buildRankedDailySharePayload, isValidPuzzleKey, parseRankedDailyLink } from "../src/share.js";

const urlOptions = { origin: "https://darkenn.com", pathname: "/" };

test("campaign share links identify the stage without including solution data or eligibility", () => {
  for (const [ruleset, id] of [["full-light", "full-3-s12"], ["half-light", "fold-8-s60"]]) {
    const payload = buildCampaignSharePayload({ ...urlOptions, ruleset,
      stage: { id, size: 4, initialBoard: [1], solution: [3] }, moves: 2 });
    const params = new URL(payload.url).searchParams;
    assert.deepEqual([...params.keys()], ruleset === "half-light" ? ["mode", "stage"] : ["stage"]);
    assert.equal(params.get("stage"), id);
    assert.doesNotMatch(payload.clipboardText, /solution|difficulty|preview/);
  }
});

test("ranked share links identify both styles by UTC day and grid and redact the board", () => {
  for (const [ruleset, size] of [["full-light", 7], ["half-light", 8]]) {
    const date = "2026-12-08";
    const payload = buildRankedDailySharePayload({ ...urlOptions,
      challenge: { date, ruleset, size, boardHash: "private" },
      result: { id: "private", board: [1, 1, 0], moves: 7, par: 7, elapsedMs: 40_128, score: 7234 } });
    const params = new URL(payload.url).searchParams;
    assert.deepEqual([...params.keys()], ["mode", "ruleset", "date", "size"]);
    assert.deepEqual(parseRankedDailyLink(params), { date, ruleset, gridSize: size });
    assert.doesNotMatch(payload.clipboardText, /private|boardHash|difficulty/);
    assert.match(payload.clipboardText, /Score 7234/);
    const practice = buildRankedDailySharePayload({ ...urlOptions,
      challenge: { date, ruleset, size },
      result: null,
      practiceResult: { moves: 5, elapsedMs: 12_340 } });
    assert.match(practice.clipboardText, /\(Practice\)/);
    assert.match(practice.clipboardText, /5 taps · 12\.34s/);
  }
  assert.equal(isValidPuzzleKey("2028-02-29"), true);
  assert.equal(isValidPuzzleKey("2026-02-29"), false);
  assert.equal(parseRankedDailyLink(new URLSearchParams("mode=casual&ruleset=half-light&size=4")), null);
});

test("the homepage expires prelaunch standard links and loads links with the board covered", () => {
  const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const applyUrl = source.match(/function applyUrlParams\(\) \{[\s\S]+?\n\}/)?.[0] ?? "";
  assert.match(applyUrl, /parseRankedDailyLink/);
  assert.match(applyUrl, /rankedDaily\.enter\(retired \? null : rankedLink\?\.date/);
  assert.match(applyUrl, /That Daily link has expired/);
  assert.doesNotMatch(applyUrl, /startDailyAttempt|consumeDailyReveal|parseDailyDeepLink|startTimer/);
});
