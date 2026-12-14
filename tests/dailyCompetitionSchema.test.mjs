import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migration = readFileSync(
  resolve(__dirname, "../supabase/migrations/20260611173303_create_daily_competition_schema.sql"),
  "utf8",
);

test("competition migration creates the required Daily tables and read surface", () => {
  assert.match(migration, /create table if not exists public\.daily_attempts/i);
  assert.match(migration, /create table if not exists public\.daily_scores/i);
  assert.match(migration, /create table if not exists private\.daily_score_audit/i);
  assert.match(migration, /create view public\.daily_leaderboard/i);
});

test("official attempt and score uniqueness are enforced by schema constraints", () => {
  assert.match(migration, /constraint daily_attempts_user_bracket_unique\s+unique \(user_id, mode, puzzle_key, grid_size, difficulty, generator_version\)/i);
  assert.match(migration, /constraint daily_scores_attempt_unique\s+unique \(attempt_id\)/i);
  assert.match(migration, /constraint daily_scores_user_bracket_unique\s+unique \(user_id, mode, puzzle_key, grid_size, difficulty, generator_version\)/i);
});

test("browser roles do not get direct write grants on competition tables", () => {
  assert.doesNotMatch(migration, /grant\s+(?:insert|update|delete|all)[^;]+public\.daily_attempts[^;]+(?:anon|authenticated)/i);
  assert.doesNotMatch(migration, /grant\s+(?:insert|update|delete|all)[^;]+public\.daily_scores[^;]+(?:anon|authenticated)/i);
  assert.match(migration, /revoke all on table public\.daily_attempts from authenticated/i);
  assert.match(migration, /revoke all on table public\.daily_scores from authenticated/i);
});

test("public leaderboard view excludes private identity and validation fields", () => {
  const viewMatch = migration.match(/create view public\.daily_leaderboard[\s\S]+?from public\.daily_scores;/i);
  assert.ok(viewMatch, "daily_leaderboard view definition should be present");
  const viewSql = viewMatch[0];

  assert.doesNotMatch(viewSql, /\buser_id\b/i);
  assert.doesNotMatch(viewSql, /\battempt_id\b/i);
  assert.doesNotMatch(viewSql, /\bpuzzle_hash\b/i);
  assert.doesNotMatch(viewSql, /\bvalidation_version\b/i);
  assert.doesNotMatch(viewSql, /\bmove_sequence\b/i);
  assert.match(viewSql, /\brank_position\b/i);
});
