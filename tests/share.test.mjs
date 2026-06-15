import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import {
  buildCasualSharePayload,
  buildDailySharePayload,
  __shareTest,
} from "../src/share.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

test("Daily share payload contains result identity but no spoilers", () => {
  const payload = buildDailySharePayload({
    origin: "https://darkenn.com",
    pathname: "/",
    puzzleKey: "2026-06-12",
    gridSize: 5,
    difficulty: "hard",
    moves: 12,
    timeMs: 84567,
    generatorVersion: "daily-v2",
  });

  assert.equal(payload.title, "Darkenn Daily");
  assert.match(payload.text, /2026-06-12/);
  assert.match(payload.text, /5×5 Hard/);
  assert.match(payload.text, /12 moves/);
  assert.match(payload.text, /84\.57s/);
  assert.match(payload.url, /mode=daily/);
  assert.match(payload.url, /date=2026-06-12/);
  assert.match(payload.url, /grid=5/);
  assert.match(payload.url, /difficulty=hard/);
  assert.doesNotMatch(payload.url, /generator=/);
  assert.doesNotMatch(payload.clipboardText, /generator=/);

  const combined = `${payload.text}\n${payload.url}\n${payload.clipboardText}`.toLowerCase();
  assert.doesNotMatch(combined, /board/);
  assert.doesNotMatch(combined, /solution/);
  assert.doesNotMatch(combined, /move_sequence|movesequence/);
  assert.doesNotMatch(combined, /minimum|vector/);
});

test("Casual share payload preserves the simple grid and difficulty link", () => {
  const payload = buildCasualSharePayload({
    origin: "https://darkenn.com",
    pathname: "/play",
    gridSize: 3,
    difficulty: "easy",
  });

  assert.equal(payload.title, "Darkenn");
  assert.equal(payload.url, "https://darkenn.com/play?grid=3&difficulty=easy");
  assert.equal(payload.clipboardText, payload.url);
  assert.match(payload.text, /3×3 easy Darkenn puzzle/);
});

test("Daily deep links validate bracket, date, and optional generator version", () => {
  const valid = __shareTest.parseDailyDeepLink(
    "?mode=daily&date=2026-06-12&grid=5&difficulty=hard",
    { todayKey: "2026-06-12", generatorVersion: "daily-v2" },
  );

  assert.deepEqual(valid, {
    ok: true,
    value: {
      mode: "daily",
      puzzleKey: "2026-06-12",
      gridSize: 5,
      difficulty: "hard",
      generatorVersion: "daily-v2",
      historical: false,
    },
  });

  const oldStyle = __shareTest.parseDailyDeepLink(
    "?mode=daily&date=2026-06-12&grid=5&difficulty=hard&generator=daily-v2",
    { todayKey: "2026-06-12", generatorVersion: "daily-v2" },
  );
  assert.equal(oldStyle.ok, true);
  assert.equal(oldStyle.value.generatorVersion, "daily-v2");

  const historical = __shareTest.parseDailyDeepLink(
    "?mode=daily&date=2026-06-11&grid=5&difficulty=hard",
    { todayKey: "2026-06-12", generatorVersion: "daily-v2" },
  );
  assert.equal(historical.ok, true);
  assert.equal(historical.value.historical, true);

  assert.equal(
    __shareTest.parseDailyDeepLink(
      "?mode=daily&date=2026-06-12&grid=5&difficulty=hard&generator=daily-v1",
      { todayKey: "2026-06-12", generatorVersion: "daily-v2" },
    ).reason,
    "unsupported-version",
  );
  assert.equal(
    __shareTest.parseDailyDeepLink(
      "?mode=daily&date=2026-06-12&grid=4&difficulty=easy",
      { todayKey: "2026-06-12", generatorVersion: "daily-v2" },
    ).reason,
    "invalid-daily-bracket",
  );
  assert.equal(
    __shareTest.parseDailyDeepLink(
      "?mode=daily&date=2026-06-13&grid=5&difficulty=hard",
      { todayKey: "2026-06-12", generatorVersion: "daily-v2" },
    ).reason,
    "future-date",
  );
});

test("main applies Daily links without revealing or committing attempts", () => {
  const mainSource = readFileSync(resolve(__dirname, "../src/main.js"), "utf8");

  assert.match(mainSource, /parseDailyDeepLink/);
  assert.match(mainSource, /enterDailyIdle\(\{ regenerate: false \}\)/);
  assert.match(mainSource, /state\.dailyLinkStatus = dailyLink\.value\.historical \? "historical" : null/);
  assert.match(mainSource, /state\.dailyLinkStatus === "historical"/);

  const applyUrlParamsBody = mainSource.match(/function applyUrlParams\(\) \{[\s\S]+?\n\}/)?.[0] ?? "";
  assert.doesNotMatch(applyUrlParamsBody, /startDailyAttempt/);
  assert.doesNotMatch(applyUrlParamsBody, /consumeDailyReveal/);
  assert.doesNotMatch(applyUrlParamsBody, /startTimer/);
});
