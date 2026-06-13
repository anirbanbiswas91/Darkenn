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
  resolve(__dirname, "../supabase/migrations/202606120001_add_daily_score_validation_helpers.sql"),
  "utf8",
);

const GRID_SCORE_WEIGHTS = {
  4: 1.0,
  5: 2.4,
  6: 5.0,
  7: 9.0,
};

const DIFFICULTY_SCORE_WEIGHTS = {
  easy: 0.75,
  medium: 1.0,
  hard: 1.45,
  expert: 2.1,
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

function calculateDailyScoreV21({ gridSize, difficulty, minMoves, moves, timeMs }) {
  const gridWeight = GRID_SCORE_WEIGHTS[gridSize];
  const difficultyWeight = DIFFICULTY_SCORE_WEIGHTS[difficulty];
  const expectedTimeSeconds = EXPECTED_TIME_SECONDS[gridSize]?.[difficulty];
  const timeSeconds = Math.max(timeMs / 1000, 1);
  const moveEfficiency = clamp(minMoves / moves, 0.35, 1.0);
  const rawTimeBonus = Math.pow(expectedTimeSeconds / timeSeconds, 0.165);
  const timeBonus = clamp(rawTimeBonus, 0.85, 1.15);

  return Math.round(
    1000 *
      gridWeight *
      difficultyWeight *
      Math.sqrt(minMoves) *
      moveEfficiency *
      timeBonus,
  );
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

test("submit-daily-score derives score fields from replayed server data", () => {
  assert.match(source, /const VALIDATION_VERSION = "daily-validator-v2\.1"/);
  assert.match(source, /const moves = payload\.moveSequence\.length/);
  assert.match(source, /const minMoves = solverResult\.moveCount/);
  assert.match(source, /computeScore\(payload\.gridSize, payload\.difficulty, moves, minMoves, payload\.timeMs\)/);
  assert.match(source, /Math\.sqrt\(minMoves\)/);
  assert.match(source, /clamp\(minMoves \/ moves, 0\.35, 1\.0\)/);
  assert.match(source, /Math\.pow\(expectedTimeSeconds \/ timeSeconds, 0\.165\)/);
  assert.match(source, /clamp\(rawTimeBonus, 0\.85, 1\.15\)/);
  assert.match(source, /score_unavailable/);
  assert.match(source, /nickname: profile\.nickname/);
  assert.match(source, /validateTimeMs/);
  assert.match(source, /moves \* 120/);
});

test("Daily score formula v2.1 fixtures match expected leaderboard values", () => {
  assert.equal(
    calculateDailyScoreV21({
      gridSize: 4,
      difficulty: "medium",
      minMoves: 4,
      moves: 6,
      timeMs: 6141,
    }),
    1533,
  );
  assert.equal(
    calculateDailyScoreV21({
      gridSize: 5,
      difficulty: "medium",
      minMoves: 11,
      moves: 11,
      timeMs: 96188,
    }),
    7722,
  );
  assert.equal(
    calculateDailyScoreV21({
      gridSize: 5,
      difficulty: "easy",
      minMoves: 6,
      moves: 54,
      timeMs: 188550,
    }),
    1312,
  );
  assert.equal(
    calculateDailyScoreV21({
      gridSize: 4,
      difficulty: "expert",
      minMoves: 3,
      moves: 3,
      timeMs: 3771,
    }),
    4183,
  );
});

test("submit-daily-score preserves first official score and idempotent retry boundaries", () => {
  assert.match(source, /\.from\("daily_scores"\)\s*\n\s*\.insert\(scoreRow\)/);
  assert.doesNotMatch(source, /\.upsert\(/);
  assert.match(source, /submission_signature/);
  assert.match(source, /duplicate_submission_changed/);
  assert.match(source, /idempotent/);
});

test("submit-daily-score ranks with the same order as the SQL leaderboard view", () => {
  assert.match(source, /\.order\("score", \{ ascending: false \}\)/);
  assert.match(source, /\.order\("moves", \{ ascending: true \}\)/);
  assert.match(source, /\.order\("time_ms", \{ ascending: true \}\)/);
  assert.match(source, /\.order\("created_at", \{ ascending: true \}\)/);
  assert.match(source, /\.order\("id", \{ ascending: true \}\)/);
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
