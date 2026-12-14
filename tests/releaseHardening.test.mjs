import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { validateNickname } from "../src/playerProfile.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

function read(relativePath) {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function listFiles(directory, extensions) {
  const result = [];

  function visit(currentDirectory) {
    for (const entry of readdirSync(currentDirectory)) {
      const fullPath = join(currentDirectory, entry);
      const stats = statSync(fullPath);

      if (stats.isDirectory()) {
        visit(fullPath);
      } else if (extensions.has(extname(fullPath))) {
        result.push(fullPath);
      }
    }
  }

  visit(resolve(root, directory));
  return result;
}

const clientFiles = [
  ...listFiles("src", new Set([".js"])),
  resolve(root, "index.html"),
  resolve(root, "auth-callback.html"),
];

const playersMigration = read("supabase/migrations/20260611144926_create_players_profile.sql");
const competitionMigration = read("supabase/migrations/20260611173303_create_daily_competition_schema.sql");
const auditMigration = read("supabase/migrations/20260612042109_add_daily_score_validation_helpers.sql");
const schemaHardeningMigration = read("supabase/migrations/20261213153243_harden_daily_release_schema.sql");
const dailyV2Migration = read("supabase/migrations/20260612223108_add_daily_v2_calibrated_generator.sql");
const startAttemptFunction = read("supabase/functions/start-daily-attempt/index.ts");
const submitScoreFunction = read("supabase/functions/submit-daily-score/index.ts");

test("browser code contains no service-role or provider client secrets", () => {
  const forbidden = [
    /SUPABASE_SERVICE_ROLE_KEY/i,
    /SUPABASE_SECRET_KEYS/i,
    /service[_-]?role/i,
    /client[_-]?secret/i,
    /GOOGLE_CLIENT_SECRET/i,
    /TWITCH_CLIENT_SECRET/i,
    /DISCORD_CLIENT_SECRET/i,
  ];

  for (const file of clientFiles) {
    const source = readFileSync(file, "utf8");
    for (const pattern of forbidden) {
      assert.doesNotMatch(source, pattern, `Unexpected secret marker in ${file}`);
    }
  }
});

test("Daily functions do not authorize from user-editable metadata", () => {
  const functionSource = `${startAttemptFunction}\n${submitScoreFunction}`;

  assert.doesNotMatch(functionSource, /raw_user_meta_data/);
  assert.doesNotMatch(functionSource, /user_metadata/);
  assert.match(functionSource, /app_metadata/);
  assert.match(functionSource, /identities/);
});

test("Daily functions bound request bodies and move sequences", () => {
  assert.match(startAttemptFunction, /MAX_REQUEST_BYTES\s*=\s*2048/);
  assert.match(startAttemptFunction, /isRequestTooLarge/);
  assert.match(startAttemptFunction, /request_too_large/);

  assert.match(submitScoreFunction, /MAX_REQUEST_BYTES\s*=\s*8192/);
  assert.match(submitScoreFunction, /isRequestTooLarge/);
  assert.match(submitScoreFunction, /request_too_large/);
  assert.match(submitScoreFunction, /getMaxMoveSequenceLength/);
  assert.match(submitScoreFunction, /move_sequence_too_long/);
});

test("RLS and grants keep direct browser writes blocked", () => {
  const schema = `${playersMigration}\n${competitionMigration}\n${auditMigration}\n${schemaHardeningMigration}\n${dailyV2Migration}`;

  assert.match(schema, /alter table public\.players enable row level security/i);
  assert.match(schema, /alter table public\.daily_attempts enable row level security/i);
  assert.match(schema, /alter table public\.daily_scores enable row level security/i);
  assert.match(schema, /alter table private\.daily_score_audit enable row level security/i);

  assert.match(schema, /revoke all on table public\.daily_attempts from anon/i);
  assert.match(schema, /revoke all on table public\.daily_attempts from authenticated/i);
  assert.match(schema, /revoke all on table public\.daily_scores from anon/i);
  assert.match(schema, /revoke all on table public\.daily_scores from authenticated/i);

  assert.doesNotMatch(schema, /grant\s+(?:insert|update|delete|all)[^;]+public\.daily_attempts[^;]+(?:anon|authenticated)/i);
  assert.doesNotMatch(schema, /grant\s+(?:insert|update|delete|all)[^;]+public\.daily_scores[^;]+(?:anon|authenticated)/i);
});

test("schema hardening addresses Supabase advisor findings", () => {
  assert.match(schemaHardeningMigration, /alter view public\.daily_leaderboard\s+set \(security_invoker = true, security_barrier = true\)/i);
  assert.match(schemaHardeningMigration, /grant select \([\s\S]+nickname[\s\S]+moves[\s\S]+time_ms[\s\S]+score[\s\S]+created_at[\s\S]+\) on table public\.daily_scores to anon/i);
  assert.match(schemaHardeningMigration, /grant select \([\s\S]+nickname[\s\S]+moves[\s\S]+time_ms[\s\S]+score[\s\S]+created_at[\s\S]+\) on table public\.daily_scores to authenticated/i);
  assert.doesNotMatch(schemaHardeningMigration, /grant select \([\s\S]+user_id[\s\S]+\) on table public\.daily_scores/i);
  assert.doesNotMatch(schemaHardeningMigration, /grant select \([\s\S]+attempt_id[\s\S]+\) on table public\.daily_scores/i);
  assert.doesNotMatch(schemaHardeningMigration, /grant select \([\s\S]+submission_signature[\s\S]+\) on table public\.daily_scores/i);
  assert.match(schemaHardeningMigration, /create policy "Public can read leaderboard-safe Daily score rows"[\s\S]+for select[\s\S]+to anon, authenticated[\s\S]+using \(true\)/i);
  assert.match(schemaHardeningMigration, /using \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(schemaHardeningMigration, /with check \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(schemaHardeningMigration, /create index if not exists daily_scores_attempt_identity_fk_idx[\s\S]+attempt_id[\s\S]+user_id[\s\S]+generator_version/i);
});

test("public leaderboard read surface contains only approved fields", () => {
  const viewMatch = dailyV2Migration.match(/create or replace view public\.daily_leaderboard[\s\S]+?from public\.daily_scores;/i);
  assert.ok(viewMatch, "daily_leaderboard view definition should exist");
  const viewSql = viewMatch[0];

  for (const forbidden of [
    /\buser_id\b/i,
    /\battempt_id\b/i,
    /\bprovider\b/i,
    /\bemail\b/i,
    /\bmove_sequence\b/i,
    /\bpuzzle_hash\b/i,
    /\bvalidation_version\b/i,
    /\bsubmission_signature\b/i,
  ]) {
    assert.doesNotMatch(viewSql, forbidden);
  }

  for (const approved of [
    /\bmode\b/i,
    /\bpuzzle_key\b/i,
    /\bgrid_size\b/i,
    /\bdifficulty\b/i,
    /\bgenerator_version\b/i,
    /\bnickname\b/i,
    /\bmoves\b/i,
    /\btime_ms\b/i,
    /\bscore\b/i,
    /\brank_position\b/i,
  ]) {
    assert.match(viewSql, approved);
  }

  assert.match(viewSql, /order by score desc, moves asc, time_ms asc, created_at asc, id asc/i);
  assert.match(dailyV2Migration, /generator_version in \('daily-v1', 'daily-v2'\)/i);
});

test("nickname validation is exactly 4-15 ASCII alphanumeric across client and schema", () => {
  assert.match(playersMigration, /nickname ~ '\^\[A-Za-z0-9\]\{4,15\}\$'/);
  assert.match(competitionMigration, /nickname ~ '\^\[A-Za-z0-9\]\{4,15\}\$'/);

  assert.equal(validateNickname("Abc1").ok, true);
  assert.equal(validateNickname("DarkennPlayer15").ok, true);
  assert.equal(validateNickname("abc").ok, false);
  assert.equal(validateNickname("DarkennPlayer999").ok, false);
  assert.equal(validateNickname("dark enn").ok, false);
  assert.equal(validateNickname("dark-enn").ok, false);
  assert.equal(validateNickname("dark_enn").ok, false);
  assert.equal(validateNickname("dark.enn").ok, false);
  assert.equal(validateNickname("দার্কেন").ok, false);
});

test("release branch avoids debug logging sensitive Daily run data", () => {
  const mainSource = read("src/main.js");
  const scoreSubmissionSource = read("src/scoreSubmission.js");

  assert.doesNotMatch(mainSource, /Daily completion recorded/);
  assert.doesNotMatch(mainSource, /Daily forfeited/);
  assert.doesNotMatch(mainSource, /console\.debug/);
  assert.doesNotMatch(scoreSubmissionSource, /console\.(?:log|debug|warn|error)/);
});

test("obsolete score scaffolding is not wired into the active app", () => {
  const mainSource = read("src/main.js");
  const indexSource = read("index.html");

  assert.doesNotMatch(mainSource, /scoreSubmission\.js/);
  assert.doesNotMatch(mainSource, /supabase\.js/);
  assert.doesNotMatch(indexSource, /scoreSubmission\.js/);
  assert.doesNotMatch(indexSource, /supabase\.js/);
});
