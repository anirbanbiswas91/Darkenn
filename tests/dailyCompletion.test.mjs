import test from "node:test";
import assert from "node:assert/strict";

import {
  appendDailyMove,
  buildDailyCompletion,
  createDailySubmissionCandidate,
  isValidMoveIndex,
  validateDailyCompletion,
} from "../src/dailyCompletion.js";

function solvedState(overrides = {}) {
  return {
    dailyStatus: "solved",
    puzzleKey: "2026-06-10",
    gridSize: 5,
    difficulty: "hard",
    moves: 3,
    timerMs: 42369.6,
    moveSequence: [12, 7, 18],
    usedHint: false,
    usedSolver: false,
    dailyPracticeOnly: false,
    leaderboardEligible: true,
    runStartedAt: 1781071200000,
    runEndedAt: 1781071242370,
    ...overrides,
  };
}

test("completion validation accepts an internally consistent solved Daily", () => {
  const completion = buildDailyCompletion(solvedState(), "daily-v1");
  const validation = validateDailyCompletion(completion);

  assert.equal(validation.valid, true);
  assert.deepEqual(validation.errors, []);
  assert.equal(completion.timeMs, 42370);
  assert.equal(completion.moves, completion.moveSequence.length);
  assert.equal(completion.completedAt, completion.runEndedAt);
});

test("move recording rejects invalid indexes without changing the sequence", () => {
  const sequence = [1, 2];

  assert.equal(isValidMoveIndex(24, 5), true);
  assert.equal(isValidMoveIndex(25, 5), false);
  assert.equal(isValidMoveIndex(-1, 5), false);
  assert.equal(isValidMoveIndex(2.5, 5), false);
  assert.deepEqual(appendDailyMove(sequence, 24, 5), [1, 2, 24]);
  assert.equal(appendDailyMove(sequence, 25, 5), null);
  assert.deepEqual(sequence, [1, 2]);
});

test("moves must equal the validated move sequence length", () => {
  const completion = buildDailyCompletion(
    solvedState({ moves: 4 }),
    "daily-v1",
  );
  const validation = validateDailyCompletion(completion);

  assert.equal(validation.valid, false);
  assert.ok(validation.errors.includes("moves must equal moveSequence length"));
});

test("invalid move indexes prevent a submit-ready completion", () => {
  const completion = buildDailyCompletion(
    solvedState({ moveSequence: [12, 25, 18] }),
    "daily-v1",
  );
  const candidate = createDailySubmissionCandidate(
    completion,
    "attempt-123",
  );

  assert.equal(candidate.ready, false);
  assert.equal(candidate.dto, null);
  assert.ok(candidate.errors.includes("moveSequence contains an invalid index"));
});

test("serializer returns the exact canonical snake_case DTO", () => {
  const completion = buildDailyCompletion(solvedState(), "daily-v1");
  const candidate = createDailySubmissionCandidate(
    completion,
    " attempt-123 ",
  );

  assert.equal(candidate.ready, true);
  assert.deepEqual(candidate.dto, {
    mode: "daily",
    puzzle_key: "2026-06-10",
    generator_version: "daily-v1",
    grid_size: 5,
    difficulty: "hard",
    move_sequence: [12, 7, 18],
    time_ms: 42370,
    attempt_id: "attempt-123",
  });
  assert.deepEqual(Object.keys(candidate.dto), [
    "mode",
    "puzzle_key",
    "generator_version",
    "grid_size",
    "difficulty",
    "move_sequence",
    "time_ms",
    "attempt_id",
  ]);
});

test("client authority fields never enter the transport DTO", () => {
  const completion = {
    ...buildDailyCompletion(solvedState(), "daily-v1"),
    score: 999999,
    rank: 1,
    solved: true,
    minimumMoves: 3,
  };
  const { dto } = createDailySubmissionCandidate(
    completion,
    "attempt-123",
  );

  assert.ok(dto);
  assert.equal("score" in dto, false);
  assert.equal("rank" in dto, false);
  assert.equal("solved" in dto, false);
  assert.equal("minimum_moves" in dto, false);
  assert.equal("leaderboardEligible" in dto, false);
  assert.equal("usedHint" in dto, false);
  assert.equal("usedSolver" in dto, false);
});

test("practice and assisted runs remain local-only", () => {
  const practice = buildDailyCompletion(
    solvedState({
      dailyPracticeOnly: true,
      leaderboardEligible: false,
    }),
    "daily-v1",
  );
  const assisted = buildDailyCompletion(
    solvedState({
      usedSolver: true,
      leaderboardEligible: false,
    }),
    "daily-v1",
  );

  assert.equal(
    createDailySubmissionCandidate(practice, "attempt-123").ready,
    false,
  );
  assert.equal(
    createDailySubmissionCandidate(assisted, "attempt-123").ready,
    false,
  );
  assert.equal(validateDailyCompletion(practice).valid, true);
  assert.equal(validateDailyCompletion(assisted).valid, true);
});

test("forfeit and running states cannot produce a completion", () => {
  for (const status of ["running", "forfeited", "idle"]) {
    const completion = buildDailyCompletion(
      solvedState({ dailyStatus: status }),
      "daily-v1",
    );
    const candidate = createDailySubmissionCandidate(
      completion,
      "attempt-123",
    );

    assert.equal(candidate.ready, false);
    assert.ok(candidate.errors.includes("status must be solved"));
  }
});

test("a server-issued attempt id is required for submission readiness", () => {
  const completion = buildDailyCompletion(solvedState(), "daily-v1");

  assert.equal(
    createDailySubmissionCandidate(completion, null).ready,
    false,
  );
  assert.equal(
    createDailySubmissionCandidate(completion, "   ").ready,
    false,
  );
});
