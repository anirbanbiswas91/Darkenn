import test from "node:test";
import assert from "node:assert/strict";

import {
  __dailyAttemptServiceTest,
  createDailyAttemptService,
} from "../src/dailyAttemptService.js";

test("startDailyAttempt sends only canonical bracket fields", async () => {
  const calls = [];
  const client = {
    functions: {
      invoke: async (name, options) => {
        calls.push({ name, options });
        return {
          data: {
            ok: true,
            official: true,
            reveal_allowed: true,
            practice_only: false,
            attempt_id: "attempt-123",
            attempt_status: "revealed",
          },
          error: null,
        };
      },
    },
  };
  const service = createDailyAttemptService({ getClient: () => client });

  const result = await service.startDailyAttempt({
    puzzleKey: "2026-06-11",
    gridSize: 5,
    difficulty: "hard",
    generatorVersion: "daily-v1",
    userId: "client-must-not-send-this",
  });

  assert.equal(result.ok, true);
  assert.equal(result.official, true);
  assert.equal(result.attemptId, "attempt-123");
  assert.deepEqual(calls, [{
    name: "start-daily-attempt",
    options: {
      body: {
        puzzle_key: "2026-06-11",
        grid_size: 5,
        difficulty: "hard",
        generator_version: "daily-v1",
      },
    },
  }]);
});

test("practice responses never expose a submission-capable attempt id", () => {
  const result = __dailyAttemptServiceTest.normalizeAttemptResponse({
    ok: true,
    official: false,
    reveal_allowed: true,
    practice_only: true,
    attempt_id: "server-should-not-send-this-for-practice",
    previous_attempt_status: "completed",
  });

  assert.equal(result.ok, true);
  assert.equal(result.official, false);
  assert.equal(result.practiceOnly, true);
  assert.equal(result.attemptId, null);
  assert.equal(result.previousStatus, "completed");
});

test("official responses must include a server attempt id", () => {
  const result = __dailyAttemptServiceTest.normalizeAttemptResponse({
    ok: true,
    official: true,
    reveal_allowed: true,
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, "missing_attempt_id");
});

test("missing function client fails closed", async () => {
  const service = createDailyAttemptService({ getClient: () => null });

  const result = await service.startDailyAttempt();

  assert.equal(result.ok, false);
  assert.equal(result.code, "client_unavailable");
});
