import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(
  resolve(__dirname, "../supabase/functions/start-daily-attempt/index.ts"),
  "utf8",
);

test("start-daily-attempt allows only Google and Twitch providers", () => {
  assert.match(source, /new Set\(\["google", "twitch"\]\)/);
  assert.match(source, /provider_not_allowed/);
  assert.match(source, /anonymous_not_allowed/);
  assert.doesNotMatch(source, /discord/);
});

test("start-daily-attempt accepts only bracket identity fields from the browser", () => {
  assert.match(source, /const allowedKeys = \["difficulty", "generator_version", "grid_size", "puzzle_key"\]/);
  assert.match(source, /new Set\(\["daily-v1", "daily-v2"\]\)/);
  assert.match(source, /unexpected_fields/);
  assert.doesNotMatch(source, /payload\.user_id/);
  assert.doesNotMatch(source, /payload\.attempt_id/);
});

test("start-daily-attempt rejects a client generator mismatch", () => {
  assert.match(source, /function resolveDailyGeneratorVersion/);
  assert.match(source, /const DAILY_GENERATOR_VERSION = "daily-v2"/);
  assert.match(source, /generatorVersion !== resolvedGeneratorVersion/);
  assert.match(source, /unsupported_generator/);
});

test("start-daily-attempt inserts the unique server-owned attempt row", () => {
  assert.match(source, /\.from\("daily_attempts"\)/);
  assert.match(source, /\.insert\(row\)/);
  assert.match(source, /isUniqueViolation/);
});

test("practice replay responses do not return an official attempt id", () => {
  assert.match(source, /official:\s*false/);
  assert.match(source, /practice_only:\s*true/);
  assert.match(source, /attempt_id:\s*null/);
});

test("start-daily-attempt prefers current Supabase secret key defaults", () => {
  assert.match(source, /SUPABASE_SECRET_KEYS/);
  assert.match(source, /getSupabaseSecretKey/);
  assert.match(source, /SUPABASE_SERVICE_ROLE_KEY/);
});
