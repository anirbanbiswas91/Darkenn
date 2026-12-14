import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(
  resolve(__dirname, "../supabase/functions/submit-daily-score/index.ts"),
  "utf8",
);
const migration = readFileSync(
  resolve(__dirname, "../supabase/migrations/20260612042109_add_daily_score_validation_helpers.sql"),
  "utf8",
);

const BASE_SCORE_TABLE = {
  4: { easy: 900, medium: 1200, hard: 1600, expert: 2100 },
  5: { easy: 1800, medium: 2600, hard: 3400, expert: 4300 },
  6: { easy: 3300, medium: 4500, hard: 5800, expert: 7200 },
  7: { easy: 5200, medium: 6800, hard: 8300, expert: 10000 },
};

const EXPECTED_TIME_SECONDS = {
  4: { easy: 20, medium: 35, hard: 55, expert: 75 },
  5: { easy: 45, medium: 80, hard: 130, expert: 180 },
  6: { easy: 90, medium: 160, hard: 260, expert: 360 },
  7: { easy: 180, medium: 300, hard: 480, expert: 720 },
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function calculateDailyScoreV3({ gridSize, difficulty, minMoves, moves, timeMs }) {
  const baseScore = BASE_SCORE_TABLE[gridSize]?.[difficulty];
  const expectedTimeSeconds = EXPECTED_TIME_SECONDS[gridSize]?.[difficulty];
  const actualTimeSeconds = Math.max(timeMs / 1000, 1);
  const hardnessBonus = minMoves * 25;
  const moveBonus = 400 * clamp(minMoves / moves, 0, 1);
  const timeBonus = 200 * expectedTimeSeconds / (expectedTimeSeconds + actualTimeSeconds);

  return Math.round(baseScore + hardnessBonus + moveBonus + timeBonus);
}

test("submit-daily-score accepts only the canonical untrusted DTO fields", () => {
  assert.match(source, /"attempt_id"/);
  assert.match(source, /"move_sequence"/);
  assert.match(source, /"time_ms"/);
  assert.match(source, /unexpected_fields/);
  assert.doesNotMatch(source, /payload\.score/);
  assert.doesNotMatch(source, /payload\.rank/);
  assert.doesNotMatch(source, /payload\.nickname/);
  assert.doesNotMatch(source, /payload\.min_moves/);
  assert.doesNotMatch(source, /payload\.solved/);
});

test("submit-daily-score verifies Google or Twitch identity before validation", () => {
  assert.match(source, /new Set\(\["google", "twitch"\]\)/);
  assert.match(source, /provider_not_allowed/);
  assert.match(source, /anonymous_not_allowed/);
  assert.doesNotMatch(source, /discord/);
});

test("submit-daily-score reconstructs and solves the frozen Daily puzzle server-side", () => {
  assert.match(source, /function generateDailyPuzzle/);
  assert.match(source, /const ALLOWED_GENERATOR_VERSIONS = new Set\(\[DAILY_GENERATOR_V1, DAILY_GENERATOR_VERSION\]\)/);
  assert.match(source, /function generateDailyV1Puzzle/);
  assert.match(source, /function generateDailyV2Puzzle/);
  assert.match(source, /DAILY_MIN_MOVE_BANDS/);
  assert.match(source, /getDailySourceMoveTarget/);
  assert.match(source, /function createSeededRandom/);
  assert.match(source, /function hashString32/);
  assert.match(source, /function solveBoard/);
  assert.match(source, /function buildToggleMatrix/);
  assert.match(source, /Daily move sequence does not solve the board/);
});

test("submit-daily-score rejects a client generator mismatch", () => {
  assert.match(source, /function resolveDailyGeneratorVersion/);
  assert.match(source, /const DAILY_GENERATOR_VERSION = "daily-v2"/);
  assert.match(source, /generatorVersion !== resolvedGeneratorVersion/);
  assert.match(source, /unsupported_generator/);
});

test("submit-daily-score derives score fields from replayed server data", () => {
  assert.match(source, /const VALIDATION_VERSION = "daily-validator-v3"/);
  assert.match(source, /const moves = payload\.moveSequence\.length/);
  assert.match(source, /const minMoves = solverResult\.moveCount/);
  assert.match(source, /computeScore\(payload\.gridSize, payload\.difficulty, moves, minMoves, payload\.timeMs\)/);
  assert.match(source, /const BASE_SCORE_TABLE/);
  assert.match(source, /const hardnessBonus = minMoves \* 25/);
  assert.match(source, /const moveBonus = 400 \* clamp\(minMoves \/ moves, 0, 1\)/);
  assert.match(source, /const timeBonus = 200 \* expectedTimeSeconds \/ \(expectedTimeSeconds \+ actualTimeSeconds\)/);
  assert.match(source, /score_unavailable/);
  assert.match(source, /nickname: profile\.nickname/);
  assert.match(source, /validateTimeMs/);
  assert.match(source, /moves \* 120/);
});

test("Daily score formula v3 fixtures match expected leaderboard values", () => {
  assert.equal(
    calculateDailyScoreV3({
      gridSize: 4,
      difficulty: "medium",
      minMoves: 4,
      moves: 6,
      timeMs: 6141,
    }),
    1737,
  );
  assert.equal(
    calculateDailyScoreV3({
      gridSize: 5,
      difficulty: "medium",
      minMoves: 11,
      moves: 11,
      timeMs: 96188,
    }),
    3366,
  );
  assert.equal(
    calculateDailyScoreV3({
      gridSize: 5,
      difficulty: "easy",
      minMoves: 6,
      moves: 54,
      timeMs: 188550,
    }),
    2033,
  );
  assert.equal(
    calculateDailyScoreV3({
      gridSize: 4,
      difficulty: "expert",
      minMoves: 3,
      moves: 3,
      timeMs: 3771,
    }),
    2765,
  );
});

test("Daily score formula v3 differentiates equal-move solves by time", () => {
  const sharedSolve = {
    gridSize: 4,
    difficulty: "medium",
    minMoves: 6,
    moves: 6,
  };

  assert.equal(calculateDailyScoreV3({ ...sharedSolve, timeMs: 4640 }), 1927);
  assert.equal(calculateDailyScoreV3({ ...sharedSolve, timeMs: 6560 }), 1918);
  assert.equal(calculateDailyScoreV3({ ...sharedSolve, timeMs: 9320 }), 1908);
});

test("submit-daily-score preserves first official score and idempotent retry boundaries", () => {
  assert.match(source, /\.from\("daily_scores"\)\s*\n\s*\.insert\(scoreRow\)/);
  assert.doesNotMatch(source, /\.upsert\(/);
  assert.match(source, /submission_signature/);
  assert.match(source, /duplicate_submission_changed/);
  assert.match(source, /idempotent/);
});

test("submit-daily-score does not wait on synchronous rank lookup", () => {
  assert.doesNotMatch(source, /function loadRank/);
  assert.doesNotMatch(source, /rank_position/);
  assert.match(source, /function scoreResponse\(scoreRow: any, idempotent = false\)/);
});

test("daily score validation helper keeps audit private and service-role-only", () => {
  assert.match(migration, /add column if not exists submission_signature/i);
  assert.match(migration, /create or replace function public\.write_daily_score_audit/i);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /insert into private\.daily_score_audit/i);
  assert.match(migration, /grant execute on function public\.write_daily_score_audit[\s\S]+to service_role/i);
  assert.match(migration, /revoke all on function public\.write_daily_score_audit[\s\S]+from anon/i);
  assert.match(migration, /revoke all on function public\.write_daily_score_audit[\s\S]+from authenticated/i);
});

test("public leaderboard remains free of private validation fields", () => {
  assert.doesNotMatch(migration, /create view public\.daily_leaderboard[\s\S]+submission_signature/i);
  assert.doesNotMatch(source, /console\.log/);
  assert.doesNotMatch(source, /email/);
});
