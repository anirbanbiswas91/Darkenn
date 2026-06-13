import test from "node:test";
import assert from "node:assert/strict";

import {
  __dailyScoreSubmissionServiceTest,
  createDailyScoreSubmissionService,
} from "../src/dailyScoreSubmissionService.js";

function submissionDto(overrides = {}) {
  return {
    mode: "daily",
    puzzle_key: "2026-06-12",
    generator_version: "daily-v1",
    grid_size: 5,
    difficulty: "hard",
    move_sequence: [1, 2, 3],
    time_ms: 42000,
    attempt_id: "attempt-123",
    score: 999999,
    nickname: "FakeName",
    min_moves: 1,
    rank: 1,
    ...overrides,
  };
}

test("submitDailyScore sends only canonical completion fields", async () => {
  const calls = [];
  const client = {
    functions: {
      invoke: async (name, options) => {
        calls.push({ name, options });
        return {
          data: {
            ok: true,
            accepted: true,
            result: {
              nickname: "Anirban91",
              mode: "daily",
              puzzle_key: "2026-06-12",
              grid_size: 5,
              difficulty: "hard",
              generator_version: "daily-v1",
              moves: 3,
              min_moves: 3,
              time_ms: 42000,
              score: 1234,
              puzzle_hash: "djb2-12345678",
              validation_version: "daily-validator-v2.1",
              created_at: "2026-06-12T00:00:00.000Z",
            },
          },
          error: null,
        };
      },
    },
  };
  const service = createDailyScoreSubmissionService({ getClient: () => client });

  const result = await service.submitDailyScore(submissionDto());

  assert.equal(result.ok, true);
  assert.equal(result.status, "accepted");
  assert.equal(result.result.nickname, "Anirban91");
  assert.equal(result.result.rankPosition, null);
  assert.deepEqual(calls, [{
    name: "submit-daily-score",
    options: {
      body: {
        mode: "daily",
        puzzle_key: "2026-06-12",
        generator_version: "daily-v1",
        grid_size: 5,
        difficulty: "hard",
        move_sequence: [1, 2, 3],
        time_ms: 42000,
        attempt_id: "attempt-123",
      },
    },
  }]);
});

test("idempotent retry is surfaced as already accepted", () => {
  const result = __dailyScoreSubmissionServiceTest.normalizeSubmissionResponse({
    ok: true,
    accepted: true,
    idempotent: true,
    result: {
      nickname: "Anirban91",
      mode: "daily",
      puzzle_key: "2026-06-12",
      grid_size: 5,
      difficulty: "hard",
      generator_version: "daily-v1",
      moves: 3,
      min_moves: 3,
      time_ms: 42000,
      score: 1234,
      puzzle_hash: "djb2-12345678",
      validation_version: "daily-validator-v2.1",
      created_at: "2026-06-12T00:00:00.000Z",
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.status, "already-accepted");
  assert.equal(result.result.rankPosition, null);
});

test("function errors are retryable and do not expose tokens", async () => {
  const service = createDailyScoreSubmissionService({
    getClient: () => ({
      functions: {
        invoke: async () => ({
          data: null,
          error: { message: "Bearer eyJ.secret access_token leaked" },
        }),
      },
    }),
  });

  const result = await service.submitDailyScore(submissionDto());

  assert.equal(result.ok, false);
  assert.equal(result.status, "retryable-error");
  assert.equal(result.code, "function_error");
  assert.doesNotMatch(result.error, /Bearer|eyJ|access_token/i);
  assert.equal(result.error, "Daily score could not be submitted. Please try again.");
});

test("missing function client fails closed", async () => {
  const service = createDailyScoreSubmissionService({ getClient: () => null });

  const result = await service.submitDailyScore(submissionDto());

  assert.equal(result.ok, false);
  assert.equal(result.status, "retryable-error");
  assert.equal(result.code, "client_unavailable");
});
